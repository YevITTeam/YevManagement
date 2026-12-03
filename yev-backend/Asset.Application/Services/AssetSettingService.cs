using Asset.Application.Dtos.AssetSettings;
using Asset.Application.Interfaces.Service;
using Asset.Domain.Entities;
using Shared.Application.Helper;
using Shared.Application.Services;
using Shared.Core.Exceptions;

namespace Asset.Application.Services
{
    public class AssetSettingService : BaseService<IAssetUnitOfWork>, IAssetSettingService
    {
        public const int DefaultLiquidationAfterMonths = 2;

        public AssetSettingService(IAssetUnitOfWork unitOfWork) : base(unitOfWork) { }

        public async Task<AssetSettingDto> GetAsync()
        {
            var setting = await GetOrCreateSettingEntityAsync();
            return await MapToDtoAsync(setting);
        }

        public async Task<AssetSettingDto> UpdateAsync(UpdateAssetSettingDto request)
        {
            var setting = await GetOrCreateSettingEntityAsync();

            if (request.ServerCheckBranchId.HasValue)
                (await _unitOfWork.Branches.GetByIdAsync(request.ServerCheckBranchId.Value)).OrThrowNotFound("Chi nhánh", request.ServerCheckBranchId.Value);

            setting.LiquidationAfterMonths = request.LiquidationAfterMonths;
            setting.ServerCheckBranchId = request.ServerCheckBranchId;
            setting.UsbSessionRetentionDays = request.UsbSessionRetentionDays;
            setting.UsbAgentEventRetentionDays = request.UsbAgentEventRetentionDays;
            setting.AuditTrailRetentionDays = request.AuditTrailRetentionDays;
            setting.LogCleanupTime = request.LogCleanupTime;

            _unitOfWork.AssetSettings.Update(setting);
            await _unitOfWork.SaveChangesAsync();

            return await MapToDtoAsync(setting);
        }

        public async Task<string?> CleanupLogsIfDueAsync()
        {
            var setting = await GetOrCreateSettingEntityAsync();
            var now = TimeHelper.GetCurrentUtcTime();
            var today = DateOnly.FromDateTime(now);
            if (setting.LastLogCleanupDate >= today || TimeOnly.FromDateTime(now) < setting.LogCleanupTime) return null;

            int files = 0, sessions = 0, agentEvents = 0, audits = 0;
            if (setting.UsbSessionRetentionDays is { } usbDays)
            {
                var cutoff = now.AddDays(-usbDays);
                files = await _unitOfWork.UsbFileEvents.DeleteWhereAsync(e => e.Session.DisconnectedAt != null && e.Session.ConnectedAt < cutoff);
                sessions = await _unitOfWork.UsbSessions.DeleteWhereAsync(s => s.DisconnectedAt != null && s.ConnectedAt < cutoff);
            }
            if (setting.UsbAgentEventRetentionDays is { } eventDays)
            {
                var cutoff = now.AddDays(-eventDays);
                agentEvents = await _unitOfWork.UsbAgentEvents.DeleteWhereAsync(e => e.OccurredAt < cutoff);
            }
            if (setting.AuditTrailRetentionDays is { } auditDays)
            {
                var cutoff = now.AddDays(-auditDays);
                audits = await _unitOfWork.AuditTrails.DeleteWhereAsync(a => a.ChangedAt < cutoff);
            }

            setting.LastLogCleanupDate = today;
            _unitOfWork.AssetSettings.Update(setting);
            await _unitOfWork.SaveChangesAsync();
            return $"phiên cắm {sessions}, thao tác file {files}, sự kiện agent {agentEvents}, lịch sử thao tác {audits}";
        }

        // The table should always have exactly 1 row (seeded via migration). Auto-create the
        // default row if it is missing for some reason (e.g. manual edits directly on the DB)
        // — this prevents both the API and background service from failing due to missing config.
        private async Task<AssetSetting> GetOrCreateSettingEntityAsync()
        {
            var settings = await _unitOfWork.AssetSettings.GetAllAsync();
            var setting = settings.FirstOrDefault();
            if (setting != null) return setting;

            setting = new AssetSetting
            {
                LiquidationAfterMonths = DefaultLiquidationAfterMonths,
                UsbSessionRetentionDays = 365,
                UsbAgentEventRetentionDays = 90,
                AuditTrailRetentionDays = 730,
                LogCleanupTime = new TimeOnly(2, 0)
            };
            await _unitOfWork.AssetSettings.AddAsync(setting);
            await _unitOfWork.SaveChangesAsync();
            return setting;
        }

        private async Task<AssetSettingDto> MapToDtoAsync(AssetSetting setting)
        {
            string? branchName = null;
            if (setting.ServerCheckBranchId.HasValue)
            {
                var branch = await _unitOfWork.Branches.GetByIdAsync(setting.ServerCheckBranchId.Value);
                branchName = branch?.BranchName;
            }

            return new AssetSettingDto
            {
                LiquidationAfterMonths = setting.LiquidationAfterMonths,
                ServerCheckBranchId = setting.ServerCheckBranchId,
                ServerCheckBranchName = branchName,
                UsbSessionRetentionDays = setting.UsbSessionRetentionDays,
                UsbAgentEventRetentionDays = setting.UsbAgentEventRetentionDays,
                AuditTrailRetentionDays = setting.AuditTrailRetentionDays,
                LogCleanupTime = setting.LogCleanupTime,
                LastLogCleanupDate = setting.LastLogCleanupDate
            };
        }
    }
}
