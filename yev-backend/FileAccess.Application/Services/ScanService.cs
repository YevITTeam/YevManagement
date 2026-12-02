using FileAccess.Application.Dtos.Scans;
using FileAccess.Application.Helpers;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Entities;
using Shared.Application.Helper;
using Shared.Application.Services;
using Shared.Application.Wrapper;
using Shared.Core.Exceptions;

namespace FileAccess.Application.Services
{
    public class ScanService : BaseService<IFileAccessUnitOfWork>, IScanService
    {
        private readonly IScanRunner _runner;
        private readonly IDomainCredentials _credentials;

        public ScanService(IFileAccessUnitOfWork unitOfWork, IScanRunner runner, IDomainCredentials credentials) : base(unitOfWork)
        {
            _runner = runner;
            _credentials = credentials;
        }

        public async Task<ScanStatusDto> GetStatusAsync()
        {
            var last = await GetRunsAsync(1, 1);
            return new(_runner.Progress.ToDto(),
                await _unitOfWork.TrackedFolders.CountAsync(_unitOfWork.TrackedFolders.GetQueryable()),
                await _unitOfWork.AdUsers.CountAsync(_unitOfWork.AdUsers.GetQueryable()),
                await _unitOfWork.AdGroups.CountAsync(_unitOfWork.AdGroups.GetQueryable()),
                last.Data.FirstOrDefault());
        }

        public async Task<ScanProgressDto> StartAsync(StartScanDto request, string userName)
        {
            var targets = new List<string>();
            if (!request.DirectoryOnly)
            {
                var servers = await _unitOfWork.FileServers.GetAllAsync();
                foreach (var id in request.ServerIds.Distinct())
                    targets.Add((servers.FirstOrDefault(s => s.Id == id) ?? throw new NotFoundException("File server", id)).Host);
                foreach (var raw in request.Paths.Select(UncPath.NormalizePath).Where(p => p.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    // Only registered hosts: any other UNC path would make the app pool account authenticate to that machine.
                    var unc = UncPath.Split(raw) ?? throw new DomainException($@"'{raw}' is not a folder path like \\server\share\...");
                    if (!servers.Any(s => s.Host.Equals(UncPath.NormalizeHost(unc.Host), StringComparison.OrdinalIgnoreCase)))
                        throw new DomainException($"Server '{unc.Host}' is not registered on the File servers page.");
                    targets.Add(raw);
                }
                if (targets.Count == 0) throw new DomainException("Choose a server or enter a path to scan.");
            }

            IDomainSession? session = null;
            if (request.UseMyAccount)
            {
                if (string.IsNullOrEmpty(request.Password)) throw new DomainException("Enter your password to scan with your account.");
                session = await _credentials.OpenSessionAsync(userName, request.Password);
            }
            if (!_runner.TryStart(new ScanStartRequest(targets, request.MaxDepth, request.DirectoryOnly, userName, session?.Account, session)))
            {
                session?.Dispose();
                throw new DomainException("A scan is running. Wait for it to finish.");
            }
            return _runner.Progress.ToDto();
        }

        public void Cancel() => _runner.Cancel();

        public async Task<ScanScheduleDto> GetScheduleAsync()
        {
            var s = await _unitOfWork.ScanSchedules.GetByIdAsync(1);
            var servers = (await _unitOfWork.FileServers.SelectAsync(x => x.ScanEnabled, x => x.Host)).Order().ToList();
            return new(s?.Enabled ?? false, s?.Days ?? 0x7F, s == null ? "03:00" : $"{s.NextRunAt:HH:mm}", s?.MaxDepth ?? _runner.DefaultMaxDepth,
                s is { Enabled: true } ? s.NextRunAt : null, servers);
        }

        public async Task<ScanScheduleDto> SaveScheduleAsync(SaveScanScheduleDto request)
        {
            var at = TimeSpan.ParseExact(request.At, @"hh\:mm", null);
            var s = await _unitOfWork.ScanSchedules.GetByIdAsync(1);
            if (s == null)
            {
                s = new ScanSchedule { Id = 1 };
                await _unitOfWork.ScanSchedules.AddAsync(s);
            }
            s.Enabled = request.Enabled;
            s.Days = request.Days & 0x7F;
            // The time of day is read back from the next run, so it is stored even while the schedule is off.
            s.NextRunAt = ScheduleHelper.NextRun(at, s.Days, TimeHelper.GetCurrentUtcTime());
            s.MaxDepth = request.MaxDepth;
            await _unitOfWork.SaveChangesAsync();
            return await GetScheduleAsync();
        }

        public async Task<PagedResponse<ScanRunDto>> GetRunsAsync(int pageIndex, int pageSize)
        {
            var query = _unitOfWork.ScanRuns.GetQueryable().OrderByDescending(r => r.Id);
            return await _unitOfWork.ScanRuns.ToPagedResponseAsync(query, pageIndex, Math.Clamp(pageSize, 1, 200), r => new ScanRunDto(r.Id, r.StartedAt, r.FinishedAt, r.Status, r.StartedBy, r.RunAs,
                r.DirectoryOnly, r.Targets, r.FolderCount, r.ChangedCount, r.RemovedCount, r.AccessDeniedCount, r.ErrorCount, r.Message, r.Warnings));
        }

        public async Task<PagedResponse<ReportRowDto>> GetReportAsync(int pageIndex, int pageSize, string? keyword)
        {
            var query = _unitOfWork.FolderPermissions.GetQueryable().Where(p => !p.IsInherited);
            var term = keyword?.Trim();
            if (!string.IsNullOrEmpty(term)) query = query.Where(p => p.AccountName.Contains(term) || p.Folder!.FullPath.StartsWith(term));
            query = query.OrderBy(p => p.Folder!.FullPath).ThenBy(p => p.AccountName);
            return await _unitOfWork.FolderPermissions.ToPagedResponseAsync(query, pageIndex, pageSize, p => new ReportRowDto(
                p.FolderId, p.Folder!.ServerIpOrHost, p.Folder.ShareName, p.Folder.FullPath, p.Folder.DepthLevel, p.Folder.IsInheritanceBroken,
                p.Folder.ScanStatus, p.IdentityReference, p.IdentityType.ToString(), p.FileSystemRights, p.AccessControlType, p.IsInherited));
        }

        public IAsyncEnumerable<ReportRowDto> ExportAsync(bool explicitOnly, CancellationToken ct) => _unitOfWork.TrackedFolders.StreamReportAsync(explicitOnly, ct);

        public async Task RunScheduleIfDueAsync(CancellationToken ct)
        {
            var s = await _unitOfWork.ScanSchedules.GetByIdAsync(1);
            var now = TimeHelper.GetCurrentUtcTime();
            if (s is not { Enabled: true } || s.NextRunAt > now) return;

            var hosts = await _unitOfWork.FileServers.SelectAsync(x => x.ScanEnabled, x => x.Host);
            // Shares already stored are rescanned as they are: listing a bare server again would bring back shares an admin removed.
            var nodes = await _unitOfWork.TrackedFolders.SelectAsync(f => f.ParentId == null && f.ShareName == "" && hosts.Contains(f.ServerIpOrHost), f => new { f.Id, f.ServerIpOrHost });
            var nodeIds = nodes.Select(n => (int?)n.Id).ToList();
            var shares = await _unitOfWork.TrackedFolders.SelectAsync(f => nodeIds.Contains(f.ParentId), f => new { f.ServerIpOrHost, f.FullPath });
            var targets = hosts.SelectMany(h =>
            {
                var known = shares.Where(x => x.ServerIpOrHost.Equals(h, StringComparison.OrdinalIgnoreCase)).Select(x => x.FullPath).ToList();
                return known.Count > 0 ? known : [h];
            }).ToList();

            // A scan that is still running keeps the schedule due, so it starts as soon as that scan ends.
            if (targets.Count > 0 && !_runner.TryStart(new ScanStartRequest(targets, s.MaxDepth, false, null))) return;
            s.NextRunAt = ScheduleHelper.NextRun(s.NextRunAt.TimeOfDay, s.Days, now);
            _unitOfWork.ScanSchedules.Update(s);
            await _unitOfWork.SaveChangesAsync(ct);
        }
    }
}
