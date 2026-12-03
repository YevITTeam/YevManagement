using Asset.Application.Dtos.AssetSettings;

namespace Asset.Application.Interfaces.Service
{
    public interface IAssetSettingService
    {
        Task<AssetSettingDto> GetAsync();
        Task<AssetSettingDto> UpdateAsync(UpdateAssetSettingDto request);

        // Once a day after LogCleanupTime; returns a summary when it ran, null when not due.
        Task<string?> CleanupLogsIfDueAsync();
    }
}
