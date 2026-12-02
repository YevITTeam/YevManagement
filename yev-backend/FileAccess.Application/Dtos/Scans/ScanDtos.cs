using System.ComponentModel.DataAnnotations;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Scans;

public class StartScanDto
{
    // Registered servers to scan (all their data shares).
    public List<int> ServerIds { get; set; } = [];

    // UNC paths on registered servers, one folder each.
    public List<string> Paths { get; set; } = [];

    public int? MaxDepth { get; set; }

    // Refreshes users, groups and memberships only.
    public bool DirectoryOnly { get; set; }

    // Servers without an agent are read with the signed-in user's own rights instead of the app account.
    public bool UseMyAccount { get; set; }

    public string? Password { get; set; }
}

public record ScanProgressDto(
    bool Running, string Phase, string? CurrentPath, string? Message, string[] Warnings, string RunAs,
    DateTime? StartedAt, DateTime? FinishedAt, int Folders, int Changed, int GroupsResolved, int AccessDenied, int Errors, int? RunId);

public record ScanStatusDto(ScanProgressDto Progress, int TotalFolders, int Users, int Groups, ScanRunDto? LastRun);

public record ScanRunDto(
    int Id, DateTime StartedAt, DateTime? FinishedAt, ScanRunStatus Status, string? StartedBy, string? RunAs, bool DirectoryOnly,
    string Targets, int FolderCount, int ChangedCount, int RemovedCount, int AccessDeniedCount, int ErrorCount, string? Message, string? Warnings);

public record ScanScheduleDto(bool Enabled, int Days, string At, int MaxDepth, DateTime? NextRunAt, List<string> Servers);

public class SaveScanScheduleDto
{
    public bool Enabled { get; set; }

    [Range(1, 0x7F, ErrorMessage = "Choose at least one day.")]
    public int Days { get; set; } = 0x7F;

    [Required(ErrorMessage = "Enter the time to scan at.")]
    [RegularExpression(@"^([01]\d|2[0-3]):[0-5]\d$", ErrorMessage = "Enter the time as HH:mm.")]
    public string At { get; set; } = "03:00";

    public int MaxDepth { get; set; } = -1;
}

public record ReportRowDto(
    int FolderId, string Server, string Share, string Path, int Depth, bool InheritanceDisabled, ScanStatus Status,
    string Principal, string Type, string Rights, string AccessType, bool Inherited);
