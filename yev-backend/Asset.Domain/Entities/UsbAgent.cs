namespace Asset.Domain.Entities;

// One PC running YevUsbAgent, upserted by its periodic sync so stopped or outdated agents show up.
public partial class UsbAgent
{
    public int Id { get; set; }

    public string MachineName { get; set; } = null!;

    public string? AgentVersion { get; set; }

    public string? WindowsUser { get; set; }

    public DateTime FirstSeenAt { get; set; }

    public DateTime LastSeenAt { get; set; }

    // Matched the way ingest matches a PC; null when the computer name is in no Device.
    public int? DeviceId { get; set; }

    // Pending remote uninstall; cleared once handed to the agent so a later reinstall is not removed again.
    public DateTime? UninstallRequestedAt { get; set; }

    public string? UninstallRequestedBy { get; set; }

    // Server signature over the command payload, checked by the agent against its embedded update key.
    public string? UninstallSignature { get; set; }

    public virtual Device? Device { get; set; }
}
