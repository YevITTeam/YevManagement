using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using FileAccess.Application.Dtos.Agents;
using FileAccess.Application.Dtos.Scans;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Domain.Entities;
using FileAccess.Domain.Enums;
using FileAccess.Infrastructure.Ad;
using FileAccess.Infrastructure.Agents;
using FileAccess.Infrastructure.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shared.Application.Helper;

namespace FileAccess.Infrastructure.Scanning;

// MaxDepth counts levels below each target; FullAclDepth is how many levels from the share root also store inherited entries.
public record ScanJob(IReadOnlyList<string> Targets, int MaxDepth, string Domain, int FullAclDepth, int SmbParallelism, int AgentParallelism);

// Reads folder permissions (over SMB, or streamed by the server's agent) and writes only what changed since the last scan.
public class FolderScanner : IFolderScanner
{
    // Stays under SQL Server's 2100-parameter limit for the IN lists of one flush.
    const int FlushSize = 1000;

    readonly LdapDirectory _ad;
    readonly AgentClient _agents;
    readonly IDbContextFactory<FileAccessDbContext> _dbFactory;
    readonly IDomainCredentials _credentials;
    readonly ILogger<FolderScanner> _log;

    public FolderScanner(LdapDirectory ad, AgentClient agents, IDbContextFactory<FileAccessDbContext> dbFactory, IDomainCredentials credentials, ILogger<FolderScanner> log)
    {
        _ad = ad;
        _agents = agents;
        _dbFactory = dbFactory;
        _credentials = credentials;
        _log = log;
    }

    sealed record Ctx(ScanJob Job, ScanProgress Progress, string Host, string Share, CancellationToken Ct, HashSet<int> Seen, SemaphoreSlim WriteLock,
        int RootId = 0, int BaseDepth = 0);

    // Returns how many stored folders were removed because they are gone from the servers.
    public async Task<int> ScanAsync(ScanJob job, ScanProgress progress, CancellationToken ct)
    {
        var writeLock = new SemaphoreSlim(1); // one writer at a time keeps batches from contending for locks on the same tables
        var removed = 0;
        foreach (var root in ExpandTargets(job.Targets, progress))
        {
            ct.ThrowIfCancellationRequested();
            progress.CurrentPath = root;
            var (host, share) = ParseRoot(root);
            var ctx = new Ctx(job, progress, host, share, ct, [], writeLock);

            var failures = progress.AccessDenied + progress.Errors;
            if (!await ScanRootAsync(root, ctx)) continue;
            // A folder that could not be read hides its children, so nothing is treated as deleted then.
            if (progress.AccessDenied + progress.Errors != failures)
            {
                progress.Warn($"{root}: some folders could not be read, so folders deleted on the server were not removed from the data.");
                continue;
            }
            removed += await RemoveUnseenAsync(root, ctx.Seen, ct);
        }
        return removed;
    }

    // Stored folders keep their ids across scans, so whatever points at them stays valid.
    async Task<bool> ScanRootAsync(string root, Ctx ctx)
    {
        var (parentId, baseDepth) = await EnsureAncestorsAsync(root, ctx);
        ctx = ctx with { RootId = parentId, BaseDepth = baseDepth };

        if (_agents.Has(ctx.Host))
        {
            try { await ScanViaAgentAsync(root, ctx); return true; }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _log.LogWarning(ex, "Agent scan of {Root} failed", root);
                ctx.Progress.Fail($"{root}: {ex.GetBaseException().Message}");
                return false;
            }
        }

        var rootDir = new DirectoryInfo(root);
        var rootFolder = BuildFolder(rootDir, baseDepth, null, ctx);
        await FlushAsync([rootFolder], ctx);
        if (rootFolder.ScanStatus != ScanStatus.Success) return false;
        if (ctx.Job.MaxDepth < 1) return true;
        ctx = ctx with { RootId = rootFolder.Id };

        List<DirectoryInfo> level1;
        try { level1 = ListSubDirs(rootDir); }
        catch (Exception ex) { _log.LogWarning(ex, "Could not list {Root}", root); await MarkAsync(rootFolder.Id, ex, ctx.Progress); return false; }

        // Each level-1 folder (usually a department) is an independent subtree.
        await Parallel.ForEachAsync(level1, new ParallelOptions { MaxDegreeOfParallelism = ctx.Job.SmbParallelism, CancellationToken = ctx.Ct },
            async (dir, token) =>
            {
                var sink = new List<TrackedFolder>();
                var local = ctx with { Ct = token };
                await ScanSubtreeAsync(dir, baseDepth + 1, null, sink, local);
                await FlushAsync(sink, local);
            });
        return true;
    }

    async Task ScanViaAgentAsync(string root, Ctx ctx)
    {
        var shareRoot = $@"\\{ctx.Host}\{ctx.Share}";
        var relative = root.Length > shareRoot.Length ? root[(shareRoot.Length + 1)..] : "";
        // Branches interleave, so a parent is found by its path: among folders not stored yet, else by its stored id.
        // ponytail: 64-bit path hashes keep a million-folder share in tens of MB; a collision would only misparent one folder
        var pending = new Dictionary<string, TrackedFolder>(StringComparer.OrdinalIgnoreCase);
        var stored = new Dictionary<ulong, int>();
        var batch = new List<(string Relative, TrackedFolder Folder)>();

        async Task StoreBatchAsync()
        {
            await FlushAsync(batch.Select(b => b.Folder).ToList(), ctx);
            foreach (var (rel, folder) in batch) { stored[PathKey(rel)] = folder.Id; pending.Remove(rel); }
            batch.Clear();
        }

        await foreach (var f in _agents.ScanAsync(ctx.Host, new AgentScanRequest(ctx.Share, relative, ctx.Job.MaxDepth, ctx.Job.AgentParallelism), ctx.Ct))
        {
            TrackedFolder? parent = null;
            if (f.Depth > 0)
            {
                var up = f.RelativePath.Contains('\\') ? f.RelativePath[..f.RelativePath.LastIndexOf('\\')] : "";
                parent = pending.GetValueOrDefault(up)
                    ?? (stored.TryGetValue(PathKey(up), out var id) ? new TrackedFolder { Id = id } : throw new InvalidOperationException("The agent sent a folder before its parent."));
            }
            var path = f.RelativePath.Length == 0 ? root : root + "\\" + f.RelativePath;
            var folder = BuildFolder(new DirectoryInfo(path), ctx.BaseDepth + f.Depth, parent, ctx, () => ReadAgent(f));
            if (f.Sddl != null && f.Status != ScanStatus.Success) // permissions known, listing failed
            {
                Fail(folder, f.Status == ScanStatus.AccessDenied ? new UnauthorizedAccessException(f.Error) : new IOException(f.Error));
                ctx.Progress.ListingFailed(folder.ScanStatus);
            }

            if (f.Depth == 0)
            {
                await FlushAsync([folder], ctx);
                stored[PathKey("")] = folder.Id;
                continue;
            }
            pending[f.RelativePath] = folder;
            batch.Add((f.RelativePath, folder));
            if (batch.Count >= FlushSize) await StoreBatchAsync();
        }
        await StoreBatchAsync();
    }

    public async Task RefreshFolderAsync(int folderId, CancellationToken ct, string? sddl = null)
    {
        await using var db = await _dbFactory.CreateDbContextAsync(ct);
        var stored = await db.TrackedFolders.FirstOrDefaultAsync(f => f.Id == folderId, ct);
        if (stored == null) return;

        var (host, share) = ParseRoot(stored.FullPath);
        var job = new ScanJob([], 0, _credentials.Domain, 1, 1, 1);
        var ctx = new Ctx(job, new ScanProgress(), host, share, ct, [], new SemaphoreSlim(1));
        Func<DirectorySecurity>? read = sddl == null ? null : () => FromSddl(sddl);
        if (read == null && share.Length > 0 && _agents.Has(host))
        {
            // The app account often cannot read the folder; the agent can, and depth 0 returns just the folder itself.
            var shareRoot = $@"\\{host}\{share}";
            var relative = stored.FullPath.Length > shareRoot.Length ? stored.FullPath[(shareRoot.Length + 1)..] : "";
            AgentFolder? self = null;
            await foreach (var f in _agents.ScanAsync(host, new AgentScanRequest(share, relative, 0, 1), ct)) { self = f; break; }
            if (self == null) throw new IOException("The agent returned nothing for this folder.");
            read = () => ReadAgent(self);
        }
        var fresh = BuildFolder(new DirectoryInfo(stored.FullPath), stored.DepthLevel, null, ctx, read);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.FolderPermissions.Where(p => p.FolderId == folderId).ExecuteDeleteAsync(ct);
        foreach (var p in fresh.Permissions) p.FolderId = folderId;
        db.FolderPermissions.AddRange(fresh.Permissions);
        stored.IsInheritanceBroken = fresh.IsInheritanceBroken;
        stored.ScanStatus = fresh.ScanStatus;
        stored.ErrorMessage = fresh.ErrorMessage;
        stored.AclHash = Hash(fresh);
        stored.LastChangedAt = TimeHelper.GetCurrentUtcTime();
        await db.SaveChangesAsync(ct);

        // The change also reached the subfolders, so their stored inherited copies are stale; the resolver rebuilds them from this folder.
        var below = stored.FullPath + "\\";
        await db.FolderPermissions.Where(p => p.IsInherited && p.Folder!.FullPath.StartsWith(below)).ExecuteDeleteAsync(ct);
        await tx.CommitAsync(ct);
    }

    // Keeps principals of the domain, Everyone and SIDs that did not translate; drops BUILTIN, NT AUTHORITY, local and other-domain accounts.
    // App capability SIDs (S-1-15-...) are no one to manage, and some are longer than the AccountName column.
    static bool IsTracked(string id, string domain) =>
        id.Equals("Everyone", StringComparison.OrdinalIgnoreCase)
        || id.StartsWith(domain + "\\", StringComparison.OrdinalIgnoreCase)
        || id.StartsWith("S-1-", StringComparison.Ordinal) && !id.StartsWith("S-1-15-", StringComparison.Ordinal);

    // Stores what is above the target and missing (server node, share root, folders in between), so every server is one tree.
    async Task<(int ParentId, int Depth)> EnsureAncestorsAsync(string root, Ctx ctx)
    {
        var server = $@"\\{ctx.Host}";
        var share = $@"{server}\{ctx.Share}";
        var chain = new List<string> { server };
        if (root.Length > share.Length) // a share target is itself the share root, so it is not also its own ancestor
        {
            chain.Add(share);
            foreach (var seg in root[share.Length..].Split('\\', StringSplitOptions.RemoveEmptyEntries)[..^1]) chain.Add(chain[^1] + "\\" + seg);
        }

        var parentId = 0;
        await using var db = await _dbFactory.CreateDbContextAsync(ctx.Ct);
        for (var depth = 0; depth < chain.Count; depth++)
        {
            var path = chain[depth];
            var id = await db.TrackedFolders.Where(f => f.FullPath == path).Select(f => f.Id).FirstOrDefaultAsync(ctx.Ct);
            if (id == 0)
            {
                // A server has no ACL of its own, so its node is created without reading the disk.
                var folder = depth == 0
                    ? new TrackedFolder { ServerIpOrHost = ctx.Host, FolderName = ctx.Host, FullPath = path, LastChangedAt = TimeHelper.GetCurrentUtcTime(), ScanStatus = ScanStatus.Success }
                    : BuildFolder(new DirectoryInfo(path), depth, null, ctx with { RootId = parentId });
                folder.AclHash = Hash(folder);
                db.TrackedFolders.Add(folder);
                await db.SaveChangesAsync(ctx.Ct);
                id = folder.Id;
            }
            parentId = id;
        }
        return (parentId, chain.Count);
    }

    async Task ScanSubtreeAsync(DirectoryInfo dir, int depth, TrackedFolder? parent, List<TrackedFolder> sink, Ctx ctx)
    {
        ctx.Ct.ThrowIfCancellationRequested();
        var folder = BuildFolder(dir, depth, parent, ctx);
        List<DirectoryInfo> subs = [];
        if (folder.ScanStatus != ScanStatus.AccessDenied && depth - ctx.BaseDepth < ctx.Job.MaxDepth)
        {
            try { subs = ListSubDirs(dir); }
            catch (Exception ex) { Fail(folder, ex); ctx.Progress.ListingFailed(folder.ScanStatus); } // recorded before the folder is flushed
        }
        sink.Add(folder);
        if (sink.Count >= FlushSize) await FlushAsync(sink, ctx);
        foreach (var sub in subs) await ScanSubtreeAsync(sub, depth + 1, folder, sink, ctx);
    }

    // Writes only new and changed folders; an unchanged folder costs one covered index lookup and no write.
    async Task FlushAsync(List<TrackedFolder> sink, Ctx ctx)
    {
        if (sink.Count == 0) return;
        await ctx.WriteLock.WaitAsync(ctx.Ct);
        try
        {
            await using var db = await _dbFactory.CreateDbContextAsync(ctx.Ct);
            var paths = sink.Select(f => f.FullPath).ToList();
            var known = (await db.TrackedFolders.AsNoTracking().Where(f => paths.Contains(f.FullPath))
                    .Select(f => new { f.Id, f.FullPath, f.AclHash }).ToListAsync(ctx.Ct))
                .ToDictionary(k => k.FullPath, StringComparer.OrdinalIgnoreCase);

            var added = new List<TrackedFolder>();
            var changed = new List<TrackedFolder>();
            foreach (var f in sink)
            {
                f.AclHash = Hash(f);
                if (!known.TryGetValue(f.FullPath, out var k)) added.Add(f);
                else
                {
                    f.Id = k.Id;
                    if (k.AclHash != f.AclHash) changed.Add(f);
                }
            }
            // A parent that is already stored is referenced by id, so EF does not try to save it again.
            foreach (var f in sink)
                if (f.Parent is { Id: > 0 } p) { f.ParentId = p.Id; f.Parent = null; }

            if (added.Count + changed.Count > 0)
            {
                var now = TimeHelper.GetCurrentUtcTime();
                await using var tx = await db.Database.BeginTransactionAsync(ctx.Ct);
                if (changed.Count > 0)
                {
                    var ids = changed.Select(c => c.Id).ToList();
                    await db.FolderPermissions.Where(p => ids.Contains(p.FolderId)).ExecuteDeleteAsync(ctx.Ct);
                }
                foreach (var f in added) { f.LastChangedAt = now; db.TrackedFolders.Add(f); }
                foreach (var f in changed) { f.LastChangedAt = now; db.TrackedFolders.Update(f); }
                await db.SaveChangesAsync(ctx.Ct);
                await tx.CommitAsync(ctx.Ct);
                ctx.Progress.FoldersChanged(added.Count + changed.Count);
            }
            foreach (var f in sink) ctx.Seen.Add(f.Id);
        }
        finally { ctx.WriteLock.Release(); }
        sink.Clear();
    }

    // Stored folders under a fully scanned root that the scan did not see again are gone from the server.
    async Task<int> RemoveUnseenAsync(string root, HashSet<int> seen, CancellationToken ct)
    {
        await using var db = await _dbFactory.CreateDbContextAsync(ct);
        db.Database.SetCommandTimeout(TimeSpan.FromMinutes(30));
        var prefix = root + "\\";
        // Id and path length only: the FullPath index covers both, and a million rows stay small in memory.
        var stored = await db.TrackedFolders.AsNoTracking().Where(f => f.FullPath == root || f.FullPath.StartsWith(prefix))
            .Select(f => new { f.Id, Length = f.FullPath.Length }).ToListAsync(ct);
        // Deepest first, so a parent is never deleted while a child still points at it.
        var gone = stored.Where(s => !seen.Contains(s.Id)).OrderByDescending(s => s.Length).Select(s => s.Id).ToList();
        foreach (var chunk in gone.Chunk(FlushSize))
        {
            var ids = chunk.ToList();
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.FolderPermissions.Where(p => ids.Contains(p.FolderId)).ExecuteDeleteAsync(ct);
            await db.TrackedFolders.Where(f => ids.Contains(f.Id)).ExecuteDeleteAsync(ct);
            await tx.CommitAsync(ct);
        }
        return gone.Count;
    }

    // What a scan stores for a folder; equal hashes mean nothing to write.
    public static long Hash(TrackedFolder f)
    {
        var sb = new StringBuilder().Append(f.IsInheritanceBroken).Append('|').Append(f.ScanStatus).Append('|').Append(f.ErrorMessage)
            .Append('|').Append(f.DepthLevel).Append('|').Append(f.ShareName);
        foreach (var key in f.Permissions.Select(p => $"{p.IdentityReference}|{p.AccountName}|{p.IdentityType}|{p.FileSystemRights}|{p.AccessControlType}|{p.IsInherited}|{p.InheritanceFlags}|{p.PropagationFlags}")
                     .Order(StringComparer.Ordinal))
            sb.Append('\n').Append(key);
        return BitConverter.ToInt64(SHA256.HashData(Encoding.UTF8.GetBytes(sb.ToString())));
    }

    // FNV-1a over the upper-cased path, matching the case-insensitive paths of Windows.
    static ulong PathKey(string relative)
    {
        var h = 14695981039346656037UL;
        foreach (var c in relative) { h ^= char.ToUpperInvariant(c); h *= 1099511628211UL; }
        return h;
    }

    static DirectorySecurity ReadAgent(AgentFolder f) =>
        f.Sddl != null ? FromSddl(f.Sddl) : throw (f.Status == ScanStatus.AccessDenied ? new UnauthorizedAccessException(f.Error) : new IOException(f.Error));

    static DirectorySecurity FromSddl(string sddl)
    {
        var acl = new DirectorySecurity();
        acl.SetSecurityDescriptorSddlForm(sddl);
        return acl;
    }

    // Junctions and symlinks are skipped to avoid cycles.
    static List<DirectoryInfo> ListSubDirs(DirectoryInfo dir) =>
        dir.EnumerateDirectories().Where(d => !d.Attributes.HasFlag(FileAttributes.ReparsePoint)).OrderBy(d => d.Name, StringComparer.OrdinalIgnoreCase).ToList();

    // read supplies the DACL when an agent already sent it; it may throw like a disk read would.
    TrackedFolder BuildFolder(DirectoryInfo dir, int depth, TrackedFolder? parent, Ctx ctx, Func<DirectorySecurity>? read = null)
    {
        var path = dir.FullName.TrimEnd('\\');
        var folder = new TrackedFolder
        {
            ServerIpOrHost = ctx.Host, ShareName = ctx.Share, DepthLevel = depth, FullPath = path,
            FolderName = path[(path.LastIndexOf('\\') + 1)..], ScanStatus = ScanStatus.Success
        };
        if (parent == null) { if (depth > 0) folder.ParentId = ctx.RootId; }
        else if (parent.Id != 0) folder.ParentId = parent.Id;
        else folder.Parent = parent;
        ctx.Ct.ThrowIfCancellationRequested();
        try
        {
            // DACL only: the parameterless GetAccessControl() also asks for Owner/Group and is refused over SMB.
            var acl = read != null ? read() : dir.GetAccessControl(AccessControlSections.Access);
            folder.IsInheritanceBroken = acl.AreAccessRulesProtected;
            // Deep levels store explicit entries only and derive the rest from their parents, which keeps the DB small.
            var includeInherited = depth - 1 <= ctx.Job.FullAclDepth;
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (FileSystemAccessRule rule in acl.GetAccessRules(true, includeInherited, typeof(NTAccount)))
            {
                var identity = rule.IdentityReference.Value;
                if (!IsTracked(identity, ctx.Job.Domain)) continue;
                var rights = rule.FileSystemRights.ToString();
                var access = rule.AccessControlType.ToString();
                if (!seen.Add($"{identity}|{rights}|{access}|{rule.IsInherited}|{(int)rule.InheritanceFlags}|{(int)rule.PropagationFlags}")) continue;

                var account = identity[(identity.LastIndexOf('\\') + 1)..];
                // Only DOMAIN\name identities are looked up in AD (not Everyone or orphaned SIDs).
                var ident = identity.Contains('\\') ? _ad.ResolveIdentity(account) : new AdIdentity(account, IdentityType.Unknown);
                folder.Permissions.Add(new FolderPermission
                {
                    IdentityReference = identity, AccountName = account, IdentityType = ident.Type,
                    FileSystemRights = rights, AccessControlType = access, IsInherited = rule.IsInherited,
                    InheritanceFlags = (int)rule.InheritanceFlags, PropagationFlags = (int)rule.PropagationFlags
                });
            }
        }
        catch (Exception ex) { Fail(folder, ex); }
        ctx.Progress.FolderScanned(folder.ScanStatus);
        return folder;
    }

    void Fail(TrackedFolder f, Exception ex)
    {
        if (ex is OperationCanceledException) throw ex;
        f.ScanStatus = ex is UnauthorizedAccessException ? ScanStatus.AccessDenied : ScanStatus.Error;
        f.ErrorMessage = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message;
        if (f.ScanStatus == ScanStatus.Error) _log.LogWarning(ex, "Scan error at {Path}", f.FullPath);
    }

    async Task MarkAsync(int id, Exception ex, ScanProgress progress)
    {
        var f = new TrackedFolder();
        Fail(f, ex);
        progress.ListingFailed(f.ScanStatus);
        await using var db = await _dbFactory.CreateDbContextAsync();
        await db.TrackedFolders.Where(x => x.Id == id).ExecuteUpdateAsync(s => s.SetProperty(x => x.ScanStatus, f.ScanStatus).SetProperty(x => x.ErrorMessage, f.ErrorMessage));
    }

    // A bare host expands to all data shares of that server.
    IEnumerable<string> ExpandTargets(IEnumerable<string> targets, ScanProgress progress)
    {
        foreach (var raw in targets)
        {
            var target = raw.Trim().Replace('/', '\\').TrimEnd('\\');
            if (target.StartsWith(@"\\") && target[2..].Contains('\\')) { yield return target; continue; }

            var host = target.Trim('\\');
            List<string> shares;
            try { shares = ShareEnumerator.List(host); }
            catch (Exception ex)
            {
                _log.LogWarning(ex, "Could not list shares of {Host}", host);
                progress.Fail($"{host}: could not list shares ({ex.Message.Trim()}).");
                continue;
            }
            if (shares.Count == 0) progress.Warn($"{host}: no data shares found (C$, ADMIN$, IPC$, ... are skipped).");
            foreach (var s in shares) yield return $@"\\{host}\{s}";
        }
    }

    static (string Host, string Share) ParseRoot(string root)
    {
        var parts = root.TrimStart('\\').Split('\\', StringSplitOptions.RemoveEmptyEntries);
        return (parts[0], parts.Length > 1 ? parts[1] : "");
    }
}
