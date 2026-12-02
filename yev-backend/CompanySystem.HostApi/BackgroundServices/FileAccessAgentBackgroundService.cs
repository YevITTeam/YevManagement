using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Enums;
using FileAccess.Infrastructure.Agents;
using FileAccess.Infrastructure.Scanning;

namespace CompanySystem.HostApi.BackgroundServices
{
    // Every 5 minutes records whether each file server agent answers; every hour pushes the signed package in
    // FileAccess:AgentUpdateFolder to agents running an older version. Agents verify the signature themselves.
    public class FileAccessAgentBackgroundService : BackgroundService
    {
        private static readonly TimeSpan CheckEvery = TimeSpan.FromMinutes(5);
        private static readonly TimeSpan UpdateEvery = TimeSpan.FromHours(1);

        private readonly IServiceScopeFactory _scopeFactory;
        private readonly AgentClient _agents;
        private readonly ScanRunner _runner;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _environment;
        private readonly ILogger<FileAccessAgentBackgroundService> _logger;
        private DateTime _lastUpdateCheck = DateTime.MinValue;

        public FileAccessAgentBackgroundService(IServiceScopeFactory scopeFactory, AgentClient agents, ScanRunner runner, IConfiguration configuration,
            IWebHostEnvironment environment, ILogger<FileAccessAgentBackgroundService> logger)
        {
            _scopeFactory = scopeFactory;
            _agents = agents;
            _runner = runner;
            _configuration = configuration;
            _environment = environment;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(CheckEvery);
            do
            {
                try
                {
                    using (var scope = _scopeFactory.CreateScope())
                        await scope.ServiceProvider.GetRequiredService<IFileServerService>().CheckAllAgentsAsync(stoppingToken);
                    if (DateTime.UtcNow - _lastUpdateCheck >= UpdateEvery)
                    {
                        _lastUpdateCheck = DateTime.UtcNow;
                        await PushUpdatesAsync(stoppingToken);
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    _logger.LogWarning(ex, "File server agent check failed");
                }
            }
            while (await timer.WaitForNextTickAsync(stoppingToken));
        }

        private async Task PushUpdatesAsync(CancellationToken ct)
        {
            var folder = Path.Combine(_environment.ContentRootPath, _configuration["FileAccess:AgentUpdateFolder"] is { Length: > 0 } f ? f : @"App_Data\FileAccessAgentUpdate");
            var zipPath = Path.Combine(folder, AgentPackage.ZipFile);
            if (!File.Exists(zipPath)) return;
            var manifest = await File.ReadAllBytesAsync(Path.Combine(folder, AgentPackage.ManifestFile), ct);
            var signature = await File.ReadAllBytesAsync(Path.Combine(folder, AgentPackage.SignatureFile), ct);
            if (AgentPackage.ReadSigned(manifest, signature) is not { } package || !Version.TryParse(package.Version, out var version))
            {
                _logger.LogWarning("The agent package in {Folder} is not signed with the release key; it is not sent", folder);
                return;
            }

            using var scope = _scopeFactory.CreateScope();
            var servers = await scope.ServiceProvider.GetRequiredService<IFileAccessUnitOfWork>().FileServers
                .SelectAsync(s => s.AgentStatus == AgentStatus.Online && s.AgentVersion != null, s => new { s.Host, s.AgentVersion });
            foreach (var server in servers)
            {
                // An agent restarting mid-scan would cut the scan off; the next round tries again.
                if (_runner.Progress.Running) return;
                if (!Version.TryParse(server.AgentVersion, out var current) || current >= version) continue;
                var target = _agents.All.FirstOrDefault(t => t.Host.Equals(server.Host, StringComparison.OrdinalIgnoreCase));
                if (target == null) continue;
                try
                {
                    var reply = await _agents.SendUpdateAsync(target, manifest, signature, zipPath, ct);
                    if (reply.Ok) _logger.LogInformation("Agent on {Host}: updating {Current} to {Version}", server.Host, current, package.Version);
                    else _logger.LogWarning("Agent on {Host} did not take {Version}: {Reason}", server.Host, package.Version, reply.Message);
                }
                catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
                {
                    _logger.LogWarning("Agent on {Host} could not be updated: {Reason}", server.Host, ex.Message);
                }
            }
        }
    }
}
