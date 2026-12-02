using System.Net;
using FileAccess.Application.Dtos.Agents;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Dtos.Scans;
using FileAccess.Domain.Entities;
using FileAccess.Domain.Enums;
using Microsoft.Win32.SafeHandles;

namespace FileAccess.Application.Interfaces.Engine
{
    // Long-lived singletons in Infrastructure that touch file servers and Active Directory; services reach them through these.

    // A verified domain logon of the signed-in user; dispose to close the Windows token.
    public interface IDomainSession : IDisposable
    {
        string Account { get; }
        SafeAccessTokenHandle Token { get; }
        NetworkCredential Credential { get; }
    }

    public interface IDomainCredentials
    {
        // NetBIOS name of the domain whose principals are tracked (e.g. YEV).
        string Domain { get; }

        // Throws a DomainException for a wrong password, a temporarily locked attempt counter or an unreachable domain.
        Task<IDomainSession> OpenSessionAsync(string userName, string password);
    }

    public record ScanStartRequest(IReadOnlyList<string> Targets, int? MaxDepth, bool DirectoryOnly, string? StartedBy, string? RunAs = null, IDomainSession? Session = null);

    public interface IScanRunner
    {
        ScanProgress Progress { get; }
        int DefaultMaxDepth { get; }

        // False when a scan is already running; the session (if any) is then still the caller's to dispose.
        bool TryStart(ScanStartRequest request);

        void Cancel();
    }

    public interface IFolderScanner
    {
        // Re-reads one stored folder; sddl is used as is when the caller already has it (an agent reply).
        Task RefreshFolderAsync(int folderId, CancellationToken ct, string? sddl = null);
    }

    public interface IFolderAclWriter
    {
        // Verifies the password and takes a slot before returning, then applies the change in the background (through the agent or
        // with the user's own logon over SMB) and refreshes the stored copy. done is the result message when it succeeds.
        Task<JobDto> StartAsync(string userName, string password, int folderId, string path, AclOp op, AclEntry? entry, AclEntry? replaces,
            AclEntry? extra, string title, string done);
    }

    public interface IJobBoard
    {
        // Runs work after the request has returned, in its own DI scope; it returns the result message, and a BaseException's message
        // becomes the failure shown to the user.
        JobDto Start(string userName, JobKind kind, string title, int? folderId, string? path, string? group, Func<IServiceProvider, Task<string>> work);

        IReadOnlyList<JobDto> Jobs(string userName);
    }

    public interface IDirectoryWriter
    {
        string CreateGroup(string? containerDn, string sam, string? description, NetworkCredential credential);
        void AddMember(string groupDn, string memberDn, NetworkCredential credential);
        void RemoveMember(string groupDn, string memberDn, NetworkCredential credential);
    }

    public record AgentCheckResult(AgentStatus Status, string? Version, bool SupportsHmac);

    public interface IAgentGateway
    {
        bool Has(string host);

        Task<AgentCheckResult> CheckAsync(FileServer server, CancellationToken ct = default);

        // Called after a FileServer changes, so the next request uses the new URL and key.
        void Invalidate();
    }
}
