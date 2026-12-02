using System.Security.Principal;
using FileAccess.Application.Dtos.Scans;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Domain.Entities;
using FileAccess.Domain.Enums;
using FileAccess.Infrastructure.Ad;
using FileAccess.Infrastructure.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Shared.Application.Helper;

namespace FileAccess.Infrastructure.Scanning;

// One scan at a time per process: Active Directory first, then the folders. Each run is recorded in ScanRuns.
public class ScanRunner : IScanRunner
{
    readonly object _gate = new();
    readonly FolderScanner _scanner;
    readonly LdapDirectory _ad;
    readonly IDbContextFactory<FileAccessDbContext> _dbFactory;
    readonly IDomainCredentials _credentials;
    readonly IConfiguration _cfg;
    readonly ILogger<ScanRunner> _log;
    CancellationTokenSource? _cts;

    public ScanRunner(FolderScanner scanner, LdapDirectory ad, IDbContextFactory<FileAccessDbContext> dbFactory, IDomainCredentials credentials,
        IConfiguration cfg, ILogger<ScanRunner> log)
    {
        _scanner = scanner;
        _ad = ad;
        _dbFactory = dbFactory;
        _credentials = credentials;
        _cfg = cfg;
        _log = log;
    }

    public ScanProgress Progress { get; } = new();

    public int DefaultMaxDepth => _cfg.GetValue("FileAccess:DefaultMaxDepth", -1);

    public bool TryStart(ScanStartRequest request)
    {
        lock (_gate)
        {
            if (Progress.Running) return false;
            var depth = request.MaxDepth ?? DefaultMaxDepth;
            var job = new ScanJob(request.Targets, depth < 0 ? int.MaxValue : Math.Min(depth, 1000), _credentials.Domain,
                _cfg.GetValue("FileAccess:FullAclDepth", 1),
                // Servers without an agent are walked inside this web process, which also serves every other module.
                Math.Clamp(_cfg.GetValue("FileAccess:SmbParallelism", 4), 1, 8),
                Math.Clamp(_cfg.GetValue("FileAccess:AgentParallelism", 8), 1, 16));
            _cts = new CancellationTokenSource();
            Progress.Start(request.RunAs ?? "Application account", TimeHelper.GetCurrentUtcTime());
            var cts = _cts;
            _ = Task.Run(() => RunAsync(job, request, cts.Token));
            return true;
        }
    }

    public void Cancel() => _cts?.Cancel();

    // A run left Running by a stopped process (recycle, deploy) is marked so its partial result is not mistaken for a finished one.
    public async Task MarkInterruptedAsync(CancellationToken ct)
    {
        await using var db = await _dbFactory.CreateDbContextAsync(ct);
        await db.ScanRuns.Where(r => r.Status == ScanRunStatus.Running)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, ScanRunStatus.Interrupted).SetProperty(r => r.FinishedAt, TimeHelper.GetCurrentUtcTime()), ct);
    }

    async Task RunAsync(ScanJob job, ScanStartRequest request, CancellationToken ct)
    {
        var run = new ScanRun
        {
            StartedAt = Progress.StartedAt ?? TimeHelper.GetCurrentUtcTime(), Status = ScanRunStatus.Running, StartedBy = request.StartedBy,
            RunAs = request.RunAs, DirectoryOnly = request.DirectoryOnly, Targets = Truncate(string.Join('\n', job.Targets), 4000)
        };
        var removed = 0;
        try
        {
            await using (var db = await _dbFactory.CreateDbContextAsync(ct))
            {
                db.ScanRuns.Add(run);
                await db.SaveChangesAsync(ct);
            }
            Progress.RunId = run.Id;

            _ad.ResetCache(request.Session?.Credential);
            // Impersonation flows through async code and Parallel.ForEachAsync, so all SMB access below runs as the user.
            if (request.Session == null) removed = await ScanAndSyncAsync(job, request.DirectoryOnly, ct);
            else removed = await WindowsIdentity.RunImpersonatedAsync(request.Session.Token, () => ScanAndSyncAsync(job, request.DirectoryOnly, ct));
            run.Status = ScanRunStatus.Completed;
            Progress.Message = Progress.Errors > 0 ? "Completed with errors" : "Completed";
        }
        catch (OperationCanceledException)
        {
            run.Status = ScanRunStatus.Cancelled;
            Progress.Message = "Cancelled";
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Scan failed");
            run.Status = ScanRunStatus.Failed;
            Progress.Message = "Error: " + ex.GetBaseException().Message;
        }
        finally
        {
            _ad.ResetCache();
            request.Session?.Dispose();
            await SaveRunAsync(run, removed);
            Progress.Finish(TimeHelper.GetCurrentUtcTime());
        }
    }

    async Task<int> ScanAndSyncAsync(ScanJob job, bool directoryOnly, CancellationToken ct)
    {
        // The directory is committed before any folder is scanned, so an interrupted folder scan never leaves it partial.
        Progress.Phase = ScanProgress.LoadingDirectory;
        var dir = await Task.Run(() => _ad.LoadDirectory(ct), ct);
        if (_ad.IsAvailable)
        {
            Progress.Phase = ScanProgress.SavingDirectory;
            await SaveDirectoryAsync(dir, ct);
        }
        else Progress.Warn("Active Directory is unreachable: users and groups were not updated, and folder principals cannot be classified as User or Group.");

        if (directoryOnly || job.Targets.Count == 0) return 0;
        Progress.Phase = ScanProgress.ScanningFolders;
        return await _scanner.ScanAsync(job, Progress, ct);
    }

    // The directory is a few thousand rows, so it is replaced whole in one transaction.
    async Task SaveDirectoryAsync(AdDirectoryData dir, CancellationToken ct)
    {
        await using var db = await _dbFactory.CreateDbContextAsync(ct);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.AdGroupMembers.ExecuteDeleteAsync(ct);
        await db.AdGroups.ExecuteDeleteAsync(ct);
        await db.AdUsers.ExecuteDeleteAsync(ct);

        db.AdUsers.AddRange(dir.Users.Select(u => new AdUser
            { SamAccountName = u.SamAccountName, DisplayName = u.DisplayName ?? u.SamAccountName, DistinguishedName = u.DistinguishedName ?? "", Department = u.Department, Email = u.Email, IsActive = u.IsActive }));
        db.AdGroups.AddRange(dir.Groups.Select(g => new AdGroup
            { SamAccountName = g.SamAccountName, GroupName = g.DisplayName ?? g.SamAccountName, DistinguishedName = g.DistinguishedName ?? "", Description = g.Description }));
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();

        var pending = 0;
        foreach (var (group, rows) in dir.Memberships)
        {
            ct.ThrowIfCancellationRequested();
            db.AdGroupMembers.AddRange(rows.Select(r => new AdGroupMember
                { GroupSamAccountName = group, MemberSamAccountName = r.MemberSam, MemberType = r.MemberType, ResolvedRootUserSam = r.ResolvedUserSam }));
            Progress.GroupResolved();
            if ((pending += rows.Count) < 20000) continue; // bounded change tracker on large directories
            await db.SaveChangesAsync(ct);
            db.ChangeTracker.Clear();
            pending = 0;
        }
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    async Task SaveRunAsync(ScanRun run, int removed)
    {
        if (run.Id == 0) return;
        try
        {
            run.FinishedAt = TimeHelper.GetCurrentUtcTime();
            run.FolderCount = Progress.Folders;
            run.ChangedCount = Progress.Changed;
            run.RemovedCount = removed;
            run.AccessDeniedCount = Progress.AccessDenied;
            run.ErrorCount = Progress.Errors;
            run.Message = Truncate(Progress.Message, 1000);
            run.Warnings = Progress.Warnings.Length == 0 ? null : string.Join('\n', Progress.Warnings);
            await using var db = await _dbFactory.CreateDbContextAsync();
            db.ScanRuns.Update(run);
            await db.SaveChangesAsync();
        }
        catch (Exception ex) { _log.LogWarning(ex, "Could not record scan run {Id}", run.Id); }
    }

    static string Truncate(string? s, int max) => s == null ? "" : s.Length > max ? s[..max] : s;
}
