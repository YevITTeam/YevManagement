using System.Security.AccessControl;
using System.Security.Principal;
using FileAccess.Application.Dtos.Agents;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Helpers;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Domain.Enums;
using FileAccess.Infrastructure.Agents;
using FileAccess.Infrastructure.Scanning;
using Microsoft.Extensions.Logging;
using Shared.Core.Exceptions;

namespace FileAccess.Infrastructure.Permissions;

// A server with an agent applies the change itself after checking the user's rights (Authz); others are changed over SMB with the user's own logon.
public class FolderAclWriter : IFolderAclWriter
{
    // A change can propagate over a large tree for minutes; more at once would tie up the web process.
    static readonly SemaphoreSlim Slots = new(2);

    readonly IDomainCredentials _credentials;
    readonly IJobBoard _jobs;
    readonly AgentClient _agents;
    readonly FolderScanner _scanner;
    readonly ILogger<FolderAclWriter> _log;

    public FolderAclWriter(IDomainCredentials credentials, IJobBoard jobs, AgentClient agents, FolderScanner scanner, ILogger<FolderAclWriter> log)
    {
        _credentials = credentials;
        _jobs = jobs;
        _agents = agents;
        _scanner = scanner;
        _log = log;
    }

    public async Task<JobDto> StartAsync(string userName, string password, int folderId, string path, AclOp op, AclEntry? entry, AclEntry? replaces,
        AclEntry? extra, string title, string done)
    {
        // The password is checked on every path, also for agents that would not need it.
        var session = await _credentials.OpenSessionAsync(userName, password);
        if (!await Slots.WaitAsync(0))
        {
            session.Dispose();
            throw new DomainException("Two permission changes are already running. Try again when one has finished.");
        }

        // A change can propagate over a large tree for minutes while the user moves on.
        return _jobs.Start(userName, JobKind.Permission, title, folderId, path, null, async _ =>
        {
            try
            {
                var refreshed = await ApplyAsync(session, userName, folderId, path, op, entry, replaces, extra);
                return done + (refreshed ? "" : " Rescan to update the view.");
            }
            finally
            {
                session.Dispose();
                Slots.Release();
            }
        });
    }

    async Task<bool> ApplyAsync(IDomainSession session, string userName, int folderId, string path, AclOp op, AclEntry? entry, AclEntry? replaces, AclEntry? extra)
    {
        var summary = entry == null ? op.ToString() : $"{op} {entry.Type} {entry.Rights} for {entry.Principal}";
        if (UncPath.Split(path) is { } unc && _agents.Has(unc.Host))
        {
            var reply = await _agents.SendAclAsync(unc.Host, new AgentRequest(session.Account, unc.Share, unc.Relative, op, entry, replaces, extra));
            if (!reply.Ok)
            {
                _log.LogWarning("Agent on {Host} refused {Actor}: {Change} on {Path}: {Reason}", unc.Host, userName, summary, path, reply.Message);
                throw new DomainException(reply.Message);
            }
            _log.LogInformation("Permission change by {Actor} via agent: {Change} on {Path}", userName, summary, path);
            return await RefreshAsync(folderId, path, reply.Sddl);
        }

        var applied = true;
        try
        {
            await WindowsIdentity.RunImpersonatedAsync(session.Token, () =>
            {
                var dir = new DirectoryInfo(path);
                var acl = dir.GetAccessControl(AccessControlSections.Access); // DACL only, as in scans
                if (!(applied = AclEdit.Apply(acl, op, entry, replaces, extra))) return Task.CompletedTask;
                dir.SetAccessControl(acl);
                return Task.CompletedTask;
            });
        }
        catch (UnauthorizedAccessException)
        {
            _log.LogWarning("Permission change refused for {Actor} on {Path}: {Change}", userName, path, summary);
            throw new DomainException("Access denied: your account cannot change permissions on this folder.");
        }
        catch (Exception ex) when (ex is ArgumentException or IOException or IdentityNotMappedException or System.ComponentModel.Win32Exception)
        {
            _log.LogWarning(ex, "Permission change by {Actor} failed on {Path}: {Change}", userName, path, summary);
            throw new DomainException(ex is IdentityNotMappedException ? "A user or group in the request was not found." : ex.Message);
        }
        if (!applied) throw new DomainException("Permission not found. Refresh and try again.");
        _log.LogInformation("Permission change by {Actor}: {Change} on {Path}", userName, summary, path);
        return await RefreshAsync(folderId, path, null);
    }

    // The change is already on the server, so a failed refresh is reported, not thrown.
    async Task<bool> RefreshAsync(int folderId, string path, string? sddl)
    {
        try { await _scanner.RefreshFolderAsync(folderId, CancellationToken.None, sddl); return true; }
        catch (Exception ex) { _log.LogWarning(ex, "Permissions were changed on {Path} but the stored copy was not refreshed", path); return false; }
    }
}
