using Asset.Application.Interfaces.Service;
using Attendance.Application.Interfaces.Service;

namespace CompanySystem.HostApi.BackgroundServices
{
    // Polls instead of sleeping until the run time, so a changed LogCleanupTime applies without a restart and a missed day catches up.
    public class LogRetentionBackgroundService : BackgroundService
    {
        private static readonly TimeSpan PollEvery = TimeSpan.FromMinutes(10);

        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<LogRetentionBackgroundService> _logger;

        public LogRetentionBackgroundService(IServiceScopeFactory scopeFactory, ILogger<LogRetentionBackgroundService> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await Task.Delay(PollEvery, stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }

                await RunAsync("Quản lý thiết bị", sp => sp.GetRequiredService<IAssetSettingService>().CleanupLogsIfDueAsync());
                await RunAsync("Chấm công", sp => sp.GetRequiredService<IAttendanceSettingService>().CleanupLogsIfDueAsync());
            }
        }

        private async Task RunAsync(string module, Func<IServiceProvider, Task<string?>> cleanup)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var summary = await cleanup(scope.ServiceProvider);
                if (summary != null) _logger.LogInformation("LogRetention {Module}: đã xóa {Summary}.", module, summary);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "LogRetention {Module}: lỗi khi xóa log quá hạn.", module);
            }
        }
    }
}
