namespace FileAccess.Domain.Entities;

// Single row (Id = 1); the servers it scans are those with FileServer.ScanEnabled.
public partial class ScanSchedule
{
    public int Id { get; set; } = 1;

    public bool Enabled { get; set; }

    // One bit per DayOfWeek (bit 0 = Sunday).
    public int Days { get; set; }

    // Vietnam time; its time of day is when the scan runs on every chosen day.
    public DateTime NextRunAt { get; set; }

    // Negative means unlimited.
    public int MaxDepth { get; set; } = -1;
}
