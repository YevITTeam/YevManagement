using System.ComponentModel.DataAnnotations;

namespace Asset.Application.Dtos.AssetSettings
{
    public class UpdateAssetSettingDto
    {
        [Range(1, 120, ErrorMessage = "Số tháng giữa 2 lần tự động xóa thiết bị đã thanh lý phải từ 1 đến 120.")]
        public int LiquidationAfterMonths { get; set; }

        public int? ServerCheckBranchId { get; set; }

        [Range(30, 3650, ErrorMessage = "Số ngày lưu nhật ký thiết bị ngoại vi phải từ 30 đến 3650.")]
        public int? UsbSessionRetentionDays { get; set; }

        [Range(7, 3650, ErrorMessage = "Số ngày lưu sự kiện agent phải từ 7 đến 3650.")]
        public int? UsbAgentEventRetentionDays { get; set; }

        [Range(30, 3650, ErrorMessage = "Số ngày lưu lịch sử thao tác phải từ 30 đến 3650.")]
        public int? AuditTrailRetentionDays { get; set; }

        public TimeOnly LogCleanupTime { get; set; }
    }
}
