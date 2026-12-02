using FileAccess.Application.Interfaces.Service;
using FileAccess.Infrastructure.Scanning;

namespace CompanySystem.HostApi.BackgroundServices
{
    // Starts the saved scan schedule when due. A run left Running by a stopped process is marked Interrupted first.
    public class FileAccessScanBackgroundService : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ScanRunner _runner;
        private readonly ILogger<FileAccessScanBackgroundService> _logger;

        public FileAccessScanBackgroundService(IServiceScopeFactory scopeFactory, ScanRunner runner, ILogger<FileAccessScanBackgroundService> logger)
        {
            _scopeFactory = scopeFactory;
            _runner = runner;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            try { await _runner.MarkInterruptedAsync(stoppingToken); }
            catch (Exception ex) when (ex is not OperationCanceledException) { _logger.LogWarning(ex, "Could not mark interrupted scan runs"); }

            using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    await scope.ServiceProvider.GetRequiredService<IScanService>().RunScheduleIfDueAsync(stoppingToken);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    _logger.LogWarning(ex, "Scheduled folder scan check failed");
                }
            }
        }
    }
}
