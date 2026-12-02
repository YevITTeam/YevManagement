using FileAccess.Application.Dtos.Folders;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Helpers;
using FileAccess.Application.Interfaces.Engine;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Entities;
using FileAccess.Domain.Enums;
using Microsoft.Extensions.DependencyInjection;
using Shared.Application.Services;
using Shared.Core.Exceptions;
using System.Linq.Expressions;

namespace FileAccess.Application.Services
{
    public class FolderService : BaseService<IFileAccessUnitOfWork>, IFolderService
    {
        private const int SearchLimit = 30;
        private readonly IScanRunner _runner;
        private readonly IFolderScanner _scanner;
        private readonly IAgentGateway _agents;
        private readonly IJobBoard _jobs;

        public FolderService(IFileAccessUnitOfWork unitOfWork, IScanRunner runner, IFolderScanner scanner, IAgentGateway agents, IJobBoard jobs) : base(unitOfWork)
        {
            _runner = runner;
            _scanner = scanner;
            _jobs = jobs;
            _agents = agents;
        }

        public async Task<List<FolderNodeDto>> GetChildrenAsync(int? parentId)
        {
            var query = _unitOfWork.TrackedFolders.GetQueryable().Where(f => f.ParentId == parentId).OrderBy(f => f.FolderName);
            return await _unitOfWork.TrackedFolders.ToListAsync(query, Node());
        }

        public async Task<List<FolderNodeDto>> SearchAsync(string? q)
        {
            var term = UncPath.NormalizePath(q ?? "");
            if (term.Length < 3) return [];
            var folders = _unitOfWork.TrackedFolders.GetQueryable();

            // A pasted path seeks the FullPath index; a contains-match over millions of paths is a full scan.
            if (term.StartsWith(@"\\"))
                return await _unitOfWork.TrackedFolders.ToListAsync(folders.Where(f => f.FullPath.StartsWith(term)).OrderBy(f => f.FullPath).Take(SearchLimit), Node());

            var lastSegment = term[(term.LastIndexOf('\\') + 1)..];
            var words = lastSegment.Split([' ', '_', '-', '.'], StringSplitOptions.RemoveEmptyEntries);
            if (words.Length == 0) return [];
            var ids = await _unitOfWork.TrackedFolders.SearchIdsByNameAsync(words, 500);
            if (ids.Count == 0) return [];
            var query = folders.Where(f => ids.Contains(f.Id));
            if (term.Contains('\\')) query = query.Where(f => f.FullPath.Contains(term));
            return await _unitOfWork.TrackedFolders.ToListAsync(query.OrderBy(f => f.FullPath).Take(SearchLimit), Node());
        }

        public async Task<FolderPermissionsDto> GetPermissionsAsync(int id)
        {
            var folder = (await _unitOfWork.TrackedFolders.FirstOrDefaultAsync(f => f.Id == id)).OrThrowNotFound("Folder", id);
            var rules = await EffectivePermissions.ResolveAsync(_unitOfWork, folder);

            var groupNames = rules.Where(r => r.IdentityType == IdentityType.Group).Select(r => r.AccountName).Distinct().ToList();
            var descriptions = await _unitOfWork.AdGroups.SelectAsync(g => groupNames.Contains(g.SamAccountName), g => new { g.SamAccountName, g.Description });
            var members = _unitOfWork.AdGroupMembers.GetQueryable().Where(m => groupNames.Contains(m.GroupSamAccountName) && m.ResolvedRootUserSam != null);
            var counts = await _unitOfWork.AdGroupMembers.GroupCountAsync(members, m => m.GroupSamAccountName,
                g => new { Group = g.Key, Count = g.Select(m => m.ResolvedRootUserSam).Distinct().Count() });

            var groups = groupNames.ToDictionary(n => n, n => new GroupInfoDto(
                descriptions.FirstOrDefault(d => d.SamAccountName.Equals(n, StringComparison.OrdinalIgnoreCase))?.Description,
                counts.FirstOrDefault(c => c.Group.Equals(n, StringComparison.OrdinalIgnoreCase))?.Count ?? 0), StringComparer.OrdinalIgnoreCase);
            // Best practice is to grant groups; a user granted directly is flagged.
            var directUsers = rules.Where(r => r.IdentityType == IdentityType.User && r.AccessType == "Allow").Select(r => r.AccountName).Distinct().ToList();
            return new(Detail(folder), rules, directUsers, groups);
        }

        public async Task<AdvisorDto> AdviseAsync(string? path)
        {
            var p = UncPath.NormalizePath(path ?? "");
            if (p.Length < 3) throw new DomainException(@"Enter a folder path, e.g. \\10.45.1.5\Data\Accounting.");

            var candidates = new List<string>();
            for (var cur = p; cur.Length > 2; cur = cur[..cur.LastIndexOf('\\')])
            {
                candidates.Add(cur);
                if (!cur.Contains('\\')) break;
            }
            var found = await _unitOfWork.TrackedFolders.SelectAsync(f => f.ShareName != "" && candidates.Contains(f.FullPath), f => f);
            var folder = found.OrderByDescending(f => f.FullPath.Length).FirstOrDefault()
                ?? throw new DomainException("No data for this path. Scan the root folder on the Scan & report page.");

            var rules = await EffectivePermissions.ResolveAsync(_unitOfWork, folder);
            var allowGroups = rules.Where(r => r.AccessType == "Allow" && r.IdentityType == IdentityType.Group).ToList();
            var names = allowGroups.Select(r => r.AccountName).Distinct().ToList();
            var desc = await _unitOfWork.AdGroups.SelectAsync(g => names.Contains(g.SamAccountName), g => new { g.SamAccountName, g.Description });

            List<AdvisorGroupDto> Pick(params RightsLevel[] levels) => allowGroups.Where(r => levels.Contains(r.Level))
                .Select(r => new AdvisorGroupDto(r.AccountName, desc.FirstOrDefault(d => d.SamAccountName.Equals(r.AccountName, StringComparison.OrdinalIgnoreCase))?.Description, r.Rights, r.InheritedFrom))
                .ToList();

            var node = (await _unitOfWork.TrackedFolders.ToListAsync(_unitOfWork.TrackedFolders.GetQueryable().Where(f => f.Id == folder.Id), Node())).First();
            return new(p, node, folder.FullPath.Equals(p, StringComparison.OrdinalIgnoreCase),
                Pick(RightsLevel.Read, RightsLevel.ReadAndExecute, RightsLevel.ListFolderContents), // all three are what Windows calls reading
                Pick(RightsLevel.Modify), Pick(RightsLevel.FullControl),
                rules.Where(r => r.AccessType == "Deny").Select(r => new AdvisorPrincipalDto(r.AccountName, r.Rights)).ToList(),
                rules.Where(r => r.IdentityType == IdentityType.User && r.AccessType == "Allow").Select(r => new AdvisorPrincipalDto(r.AccountName, r.Rights)).ToList());
        }

        public async Task<JobDto> RescanAsync(int id, string userName)
        {
            // A running scan is about to replace these rows, and two writers on one folder would clash.
            if (_runner.Progress.Running) throw new DomainException("A scan is running. Wait for it to finish.");
            var folder = (await _unitOfWork.TrackedFolders.FirstOrDefaultAsync(f => f.Id == id)).OrThrowNotFound("Folder", id);
            if (folder.ShareName.Length == 0) throw new DomainException("Only a share or a folder in it can be rescanned here.");
            var scanner = _scanner;
            return _jobs.Start(userName, JobKind.Rescan, "Rescan", id, folder.FullPath, null, async _ =>
            {
                try
                {
                    await scanner.RefreshFolderAsync(id, CancellationToken.None);
                }
                catch (Exception ex) when (ex is not BaseException)
                {
                    throw new DomainException($"Could not read the folder: {ex.Message}");
                }
                return "Folder rescanned.";
            });
        }

        public async Task<JobDto> RemoveAsync(int id, string userName)
        {
            if (_runner.Progress.Running) throw new DomainException("A scan is running. Wait for it to finish.");
            var folder = (await _unitOfWork.TrackedFolders.FirstOrDefaultAsync(f => f.Id == id)).OrThrowNotFound("Folder", id);
            var path = folder.FullPath;
            return _jobs.Start(userName, JobKind.Remove, "Remove from data", id, path, null, async services =>
            {
                var removed = await services.GetRequiredService<IFileAccessUnitOfWork>().TrackedFolders.DeleteTreeAsync(path);
                return $"Removed {removed} folders from the data.";
            });
        }

        FolderDetailDto Detail(TrackedFolder f) => new(f.Id, f.FullPath, f.ServerIpOrHost, f.ShareName, f.DepthLevel, f.IsInheritanceBroken,
            f.ScanStatus, f.ErrorMessage, f.LastChangedAt, _agents.Has(f.ServerIpOrHost));

        Expression<Func<TrackedFolder, FolderNodeDto>> Node()
        {
            var all = _unitOfWork.TrackedFolders.GetQueryable();
            return f => new FolderNodeDto(f.Id, f.FolderName, f.FullPath, f.DepthLevel, f.IsInheritanceBroken, f.ScanStatus,
                all.Any(c => c.ParentId == f.Id),
                f.Permissions.Any(p => !p.IsInherited),
                f.Permissions.Any(p => p.IdentityType == IdentityType.User && p.AccessControlType == "Allow" && !p.IsInherited));
        }
    }
}
