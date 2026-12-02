using FileAccess.Domain.Enums;

namespace FileAccess.Domain.Entities;

// Only registered hosts may be scanned, so a typed UNC path cannot make the app authenticate to an arbitrary machine.
public partial class FileServer
{
    public int Id { get; set; }

    public string Host { get; set; } = "";

    public string? Note { get; set; }

    public bool ScanEnabled { get; set; } = true;

    public string? AgentUrl { get; set; }

    // Encrypted with ASP.NET Data Protection; never returned to the client.
    public string? AgentKeyProtected { get; set; }

    public string? AgentVersion { get; set; }

    // Agents that verify signed requests get HMAC instead of the key in a header.
    public bool AgentSupportsHmac { get; set; }

    public AgentStatus AgentStatus { get; set; }

    public DateTime? AgentCheckedAt { get; set; }

    public string? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public string? UpdatedBy { get; set; }

    public DateTime? UpdatedAt { get; set; }
}
