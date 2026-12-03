namespace Asset.Application.Dtos.AssetSettings
{
    public class AssetSettingDto
    {
        public int LiquidationAfterMonths { get; set; }
        public int? ServerCheckBranchId { get; set; }
        public string? ServerCheckBranchName { get; set; }
        // Retention days; null = keep forever.
        public int? UsbSessionRetentionDays { get; set; }
        public int? UsbAgentEventRetentionDays { get; set; }
        public int? AuditTrailRetentionDays { get; set; }
        public TimeOnly LogCleanupTime { get; set; }
        public DateOnly? LastLogCleanupDate { get; set; }
    }
}
