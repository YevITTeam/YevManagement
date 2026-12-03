using Asset.Domain.Enums;

namespace Asset.Application.Dtos.UsbLogs
{
    public class UsbSessionFilterRequest
    {
        public int PageIndex { get; set; } = 1;
        public int PageSize { get; set; } = 20;
        public int? DeviceId { get; set; }
        public string? MachineName { get; set; }
        public string? Keyword { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
        public bool UnpermittedOnly { get; set; }
        public int? PolicyResult { get; set; }
        public bool SensitiveOnly { get; set; }
        public int? UsbDeviceId { get; set; }
        public int? BranchId { get; set; }
        public int? DepartmentId { get; set; }
        public string? SortBy { get; set; }
        public bool SortDesc { get; set; }
    }

    // One USB as seen on one PC: its sessions there rolled up. Sessions of a multi-volume stick count once per letter.
    public class UsbMachineUsbDto
    {
        public int UsbDeviceId { get; set; }
        public string VendorId { get; set; } = null!;
        public string ProductId { get; set; } = null!;
        public string SerialNumber { get; set; } = null!;
        public string? FriendlyName { get; set; }
        public string? Alias { get; set; }
        public long? CapacityBytes { get; set; }
        public string DeviceClass { get; set; } = null!;
        public bool IsApproved { get; set; }
        public int AccessLevel { get; set; }
        public bool IsSharedSerial { get; set; }
        // Approved for this PC only (UsbDeviceMachines); false when the PC matches no asset Device.
        public bool ApprovedHere { get; set; }
        public List<string> DriveLetters { get; set; } = new();
        public int SessionCount { get; set; }
        public int FileEventCount { get; set; }
        public int SensitiveFileCount { get; set; }
        public DateTime LastConnectedAt { get; set; }
        public bool IsConnectedNow { get; set; }
        public int? LastPolicyResult { get; set; }
    }

    public class UsbMachineFilterRequest
    {
        public int PageIndex { get; set; } = 1;
        public int PageSize { get; set; } = 20;
        public string? Keyword { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
        public bool ConnectedNowOnly { get; set; }
        public bool SensitiveOnly { get; set; }
        // online | away (15 min-24 h) | stale (>24 h) | none (no agent, incl. in-use asset PCs that never had one).
        public string? AgentStatus { get; set; }
        public int? BranchId { get; set; }
        public int? DepartmentId { get; set; }
        public string? SortBy { get; set; }
        public bool SortDesc { get; set; }
    }

    // One PC: every agent row plus PCs that only have USB history. Grouped by MachineName so PCs matching no Device still appear.
    public class UsbMachineDto
    {
        public string MachineName { get; set; } = null!;
        public int? DeviceId { get; set; }
        public string? DeviceCode { get; set; }
        public string? BranchName { get; set; }
        public string? DepartmentName { get; set; }
        public string? LastWindowsUser { get; set; }
        public int SessionCount { get; set; }
        public int UsbDeviceCount { get; set; }
        public int FileEventCount { get; set; }
        public int SensitiveFileCount { get; set; }
        // Null = never plugged a USB.
        public DateTime? LastConnectedAt { get; set; }
        public bool IsConnectedNow { get; set; }
        public int UnpermittedCount { get; set; }
        public int BlockedCount { get; set; }
        // Agent side; AgentId null = no agent row (never installed or removed from the list).
        public int? AgentId { get; set; }
        public string? AgentVersion { get; set; }
        public DateTime? AgentFirstSeenAt { get; set; }
        public DateTime? AgentLastSeenAt { get; set; }
        // Reported within AgentLiveWindow; neither this nor IsStale = off for a while (shutdown, no network).
        public bool IsOnline { get; set; }
        public bool IsStale { get; set; }
        // Set while a remote uninstall waits for the agent's next sync.
        public DateTime? UninstallRequestedAt { get; set; }
        // UsbAgentEventType of the latest lifecycle event; null for agents before 1.3.
        public int? LastEventType { get; set; }
        public DateTime? LastEventAt { get; set; }
    }

    public class UsbSessionDto
    {
        public Guid Id { get; set; }
        public string MachineName { get; set; } = null!;
        public int? DeviceId { get; set; }
        public string? DeviceCode { get; set; }
        public string? WindowsUser { get; set; }
        public string VendorId { get; set; } = null!;
        public string ProductId { get; set; } = null!;
        public string SerialNumber { get; set; } = null!;
        public string? FriendlyName { get; set; }
        public string? UsbAlias { get; set; }
        public long? CapacityBytes { get; set; }
        public string? DriveLetter { get; set; }
        public string? VolumeLabel { get; set; }
        public DateTime ConnectedAt { get; set; }
        public DateTime? DisconnectedAt { get; set; }
        public bool? WasPermitted { get; set; }
        public int? PolicyResult { get; set; }
        public int UsbDeviceId { get; set; }
        public string DeviceClass { get; set; } = null!;
        public bool IsApproved { get; set; }
        // False = the PC's agent has gone silent, so an open session's real unplug time is unknown.
        public bool AgentOnline { get; set; }
        public int FileEventCount { get; set; }
        public int SensitiveFileCount { get; set; }
    }

    public class UsbFileEventDto
    {
        public long Id { get; set; }
        public int Action { get; set; }
        public string ActionText => Action.GetUsbFileActionText();
        public string FilePath { get; set; } = null!;
        public string? OldFilePath { get; set; }
        public long? SizeBytes { get; set; }
        public DateTime OccurredAt { get; set; }
        public bool IsSensitive { get; set; }
    }

    // File search across every PC: start from a leaked file, end at the machine, user and USB.
    public class UsbFileFilterRequest
    {
        public int PageIndex { get; set; } = 1;
        public int PageSize { get; set; } = 20;
        // Part of the file name or path; also matches the old path of a rename/copy-in.
        public string? Keyword { get; set; }
        public string? Extension { get; set; }
        public DateTime? FromDate { get; set; }
        public DateTime? ToDate { get; set; }
        // "out" = written to the USB (create/modify/rename), "in" = copied onto the PC, "deleted".
        public string? Direction { get; set; }
        // Exact size in bytes: finds a leaked file even after it was renamed.
        public long? SizeBytes { get; set; }
        public bool SensitiveOnly { get; set; }
        public int? BranchId { get; set; }
        public int? DepartmentId { get; set; }
        public string? SortBy { get; set; }
        public bool SortDesc { get; set; }
    }

    public class UsbFileSearchDto : UsbFileEventDto
    {
        public Guid SessionId { get; set; }
        public string MachineName { get; set; } = null!;
        public int? DeviceId { get; set; }
        public string? DeviceCode { get; set; }
        public string? BranchName { get; set; }
        public string? DepartmentName { get; set; }
        public string? WindowsUser { get; set; }
        public int UsbDeviceId { get; set; }
        public string? UsbAlias { get; set; }
        public string? FriendlyName { get; set; }
        public string SerialNumber { get; set; } = null!;
    }
}
