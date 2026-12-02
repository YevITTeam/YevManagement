using System.ComponentModel.DataAnnotations;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.FileServers;

// Id is null for a host that has scanned data but is not registered.
public record FileServerDto(
    int? Id, string Host, string? Note, bool ScanEnabled, string? AgentUrl, bool HasAgentKey, bool AgentSupportsHmac,
    string? AgentVersion, AgentStatus AgentStatus, DateTime? AgentCheckedAt, int ShareCount, int FolderCount);

public class SaveFileServerDto
{
    [Required(ErrorMessage = "Enter the server address.")]
    [MaxLength(100, ErrorMessage = "Server address: max 100 characters.")]
    public string Host { get; set; } = "";

    [MaxLength(200, ErrorMessage = "Note: max 200 characters.")]
    public string? Note { get; set; }

    public bool ScanEnabled { get; set; } = true;

    [MaxLength(200, ErrorMessage = "Agent URL: max 200 characters.")]
    public string? AgentUrl { get; set; }

    // Key of an agent that is already installed; empty generates a new one when AgentUrl is set.
    [MaxLength(200, ErrorMessage = "Key: max 200 characters.")]
    public string? AgentKey { get; set; }
}

public class SetAgentKeyDto
{
    // Empty generates a new key.
    [MaxLength(200, ErrorMessage = "Key: max 200 characters.")]
    public string? Key { get; set; }
}

// Shown once: the key is stored encrypted and never returned again.
public record AgentKeyDto(string Key, string InstallCommand);

public record SaveFileServerResultDto(FileServerDto Server, AgentKeyDto? AgentKey);
