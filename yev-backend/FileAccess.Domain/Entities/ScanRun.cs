using FileAccess.Domain.Enums;

namespace FileAccess.Domain.Entities;

public partial class ScanRun
{
    public int Id { get; set; }

    public DateTime StartedAt { get; set; }

    public DateTime? FinishedAt { get; set; }

    public ScanRunStatus Status { get; set; }

    // Null when the schedule started it.
    public string? StartedBy { get; set; }

    public string? RunAs { get; set; }

    public bool DirectoryOnly { get; set; }

    // One target per line.
    public string Targets { get; set; } = "";

    public int FolderCount { get; set; }

    public int ChangedCount { get; set; }

    public int RemovedCount { get; set; }

    public int AccessDeniedCount { get; set; }

    public int ErrorCount { get; set; }

    public string? Message { get; set; }

    // One warning per line.
    public string? Warnings { get; set; }
}
