using System.Security.AccessControl;
using FileAccess.Application.Dtos.Directory;
using FileAccess.Application.Helpers;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Domain.Enums;
using Shared.Application.Services;
using Shared.Core.Exceptions;

namespace FileAccess.Application.Services
{
    public class DirectoryAuditService : BaseService<IFileAccessUnitOfWork>, IDirectoryAuditService
    {
        private const int SearchLimit = 20;

        public DirectoryAuditService(IFileAccessUnitOfWork unitOfWork) : base(unitOfWork)
        {
        }

        public async Task<List<AdUserDto>> SearchUsersAsync(string? q)
        {
            var term = q?.Trim() ?? "";
            if (term.Length == 0) return [];
            var query = _unitOfWork.AdUsers.GetQueryable()
                .Where(u => u.SamAccountName.Contains(term) || u.DisplayName.Contains(term))
                .OrderBy(u => u.DisplayName).Take(SearchLimit);
            return await _unitOfWork.AdUsers.ToListAsync(query, u => new AdUserDto(u.SamAccountName, u.DisplayName, u.Department, u.Email, u.IsActive));
        }

        public async Task<List<AdGroupDto>> SearchGroupsAsync(string? q)
        {
            var term = q?.Trim() ?? "";
            if (term.Length == 0) return [];
            var query = _unitOfWork.AdGroups.GetQueryable()
                .Where(g => g.SamAccountName.Contains(term) || g.GroupName.Contains(term) || (g.Description != null && g.Description.Contains(term)))
                .OrderBy(g => g.SamAccountName).Take(SearchLimit);
            return await _unitOfWork.AdGroups.ToListAsync(query, g => new AdGroupDto(g.SamAccountName, g.GroupName, g.Description));
        }

        public async Task<UserAccessDto> GetUserAccessAsync(string sam, string currentUserName, string? currentFullName)
        {
            var isSelf = sam.Equals(currentUserName[(currentUserName.LastIndexOf('\\') + 1)..], StringComparison.OrdinalIgnoreCase);
            var user = (await _unitOfWork.AdUsers.SelectAsync(u => u.SamAccountName == sam, u => new AdUserDto(u.SamAccountName, u.DisplayName, u.Department, u.Email, u.IsActive))).FirstOrDefault();
            // Someone in no scanned group still gets an empty answer about themselves instead of a 404.
            if (user == null && !isSelf) throw new NotFoundException("User", sam);
            user ??= new AdUserDto(sam, currentFullName ?? sam, null, null, true);

            var memberships = await MembershipsAsync(sam);
            var principals = memberships.Keys.Append(sam).ToList();
            var descriptions = await Descriptions(principals);
            var access = await AccessRows(principals, sam, memberships);
            return new(user, memberships.Select(m => new MembershipDto(m.Key, descriptions.GetValueOrDefault(m.Key), m.Value)).OrderBy(g => g.Group).ToList(), access);
        }

        public async Task<GroupAccessDto> GetGroupAccessAsync(string sam)
        {
            var group = (await _unitOfWork.AdGroups.SelectAsync(g => g.SamAccountName == sam, g => new AdGroupDto(g.SamAccountName, g.GroupName, g.Description)))
                .FirstOrDefault().OrThrowNotFound("Group", sam);

            var parents = await ParentGroupsAsync(sam);
            var children = (await _unitOfWork.AdGroupMembers.SelectAsync(m => m.GroupSamAccountName == sam && m.MemberType == MemberType.Group, m => m.MemberSamAccountName))
                .Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            var related = parents.Concat(children).ToList();
            var descriptions = await Descriptions(related);
            var counts = await MemberCounts(children.Append(sam).ToList());

            var principals = parents.Append(sam).ToList();
            return new(group, counts.GetValueOrDefault(sam),
                children.Order(StringComparer.OrdinalIgnoreCase).Select(g => new RelatedGroupDto(g, descriptions.GetValueOrDefault(g), counts.GetValueOrDefault(g))).ToList(),
                parents.Order(StringComparer.OrdinalIgnoreCase).Select(g => new RelatedGroupDto(g, descriptions.GetValueOrDefault(g), 0)).ToList(),
                await AccessRows(principals, sam, null));
        }

        public async Task<GroupMembersDto> GetGroupMembersAsync(string sam)
        {
            var group = (await _unitOfWork.AdGroups.SelectAsync(g => g.SamAccountName == sam, g => new { g.SamAccountName, g.Description })).FirstOrDefault();
            var rows = await _unitOfWork.AdGroupMembers.SelectAsync(m => m.GroupSamAccountName == sam && m.ResolvedRootUserSam != null,
                m => new { User = m.ResolvedRootUserSam!, Via = m.MemberType == MemberType.Group ? m.MemberSamAccountName : null });
            var sams = rows.Select(r => r.User).Distinct().ToList();
            var users = (await _unitOfWork.AdUsers.SelectAsync(u => sams.Contains(u.SamAccountName), u => u))
                .ToDictionary(u => u.SamAccountName, StringComparer.OrdinalIgnoreCase);
            var childGroups = (await _unitOfWork.AdGroupMembers.SelectAsync(m => m.GroupSamAccountName == sam && m.MemberType == MemberType.Group, m => m.MemberSamAccountName))
                .Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase).ToList();

            var members = rows.GroupBy(r => r.User, StringComparer.OrdinalIgnoreCase).Select(g =>
            {
                var u = users.GetValueOrDefault(g.Key);
                return new GroupMemberDto(g.Key, u?.DisplayName ?? g.Key, u?.Department, u?.Email, u?.IsActive ?? true,
                    g.Select(r => r.Via).OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase).ToList(), g.Any(r => r.Via == null));
            }).OrderBy(m => m.DisplayName).ToList();
            return new(group?.SamAccountName ?? sam, group?.Description, childGroups, members);
        }

        public async Task<List<AccessChildDto>> GetAccessChildrenAsync(string sam, bool isGroup, int folderId)
        {
            Dictionary<string, List<string>>? nested = isGroup ? null : await MembershipsAsync(sam);
            var principals = (isGroup ? await ParentGroupsAsync(sam) : nested!.Keys.ToList()).Append(sam).ToHashSet(StringComparer.OrdinalIgnoreCase);

            var parent = (await _unitOfWork.TrackedFolders.SelectAsync(f => f.Id == folderId, f => f)).FirstOrDefault().OrThrowNotFound("Folder", folderId);
            var children = await _unitOfWork.TrackedFolders.SelectAsync(f => f.ParentId == folderId, f => new { f.Id, f.FullPath, f.IsInheritanceBroken });
            if (children.Count == 0) return [];

            // Deep folders store explicit entries only, so what a child inherits is whatever its parent passes on to subfolders.
            var passed = (await EffectivePermissions.ResolveAsync(_unitOfWork, parent))
                .Where(r => principals.Contains(r.AccountName) && ToSubfolder(r.AppliesTo) is not null).ToList();
            var list = principals.ToList();
            var own = (await _unitOfWork.FolderPermissions.SelectAsync(p => p.Folder!.ParentId == folderId && list.Contains(p.AccountName), p => p))
                .ToLookup(p => p.FolderId);
            var withChildren = (await _unitOfWork.TrackedFolders.GroupCountAsync(
                    _unitOfWork.TrackedFolders.GetQueryable().Where(f => f.Parent!.ParentId == folderId), f => f.ParentId, g => new { g.Key, Count = g.Count() }))
                .Select(g => g.Key).ToHashSet();

            var result = new List<AccessChildDto>();
            foreach (var c in children.OrderBy(c => c.FullPath, StringComparer.OrdinalIgnoreCase))
            {
                var stored = own[c.Id].ToList();
                var rows = stored.Select(p => Row(c.Id, c.FullPath, c.IsInheritanceBroken, p.AccountName, p.FileSystemRights, p.AccessControlType, p.IsInherited,
                    (InheritanceFlags)p.InheritanceFlags, (PropagationFlags)p.PropagationFlags, sam, nested)).ToList();
                // Shallow folders already store their inherited copies.
                if (!c.IsInheritanceBroken && !stored.Any(p => p.IsInherited))
                    rows.AddRange(passed.Select(r => new AccessRowDto(c.Id, c.FullPath, false, r.AccountName,
                        r.AccountName.Equals(sam, StringComparison.OrdinalIgnoreCase) ? null : r.AccountName, nested?.GetValueOrDefault(r.AccountName),
                        r.Rights, r.Level, r.AccessType, true, r.RightsMask, ToSubfolder(r.AppliesTo)!.Value)));
                if (rows.Count > 0) result.Add(new(c.Id, c.FullPath, c.IsInheritanceBroken, withChildren.Contains(c.Id), rows));
            }
            return result;
        }

        // Where a passed-down entry applies on the subfolder; null when it never reaches subfolders.
        static AppliesTo? ToSubfolder(AppliesTo a) => a switch
        {
            AppliesTo.ThisFolderSubfoldersFiles or AppliesTo.SubfoldersFilesOnly => AppliesTo.ThisFolderSubfoldersFiles,
            AppliesTo.ThisFolderSubfolders or AppliesTo.SubfoldersOnly => AppliesTo.ThisFolderSubfolders,
            _ => null,
        };

        async Task<Dictionary<string, List<string>>> MembershipsAsync(string sam) =>
            (await _unitOfWork.AdGroupMembers.SelectAsync(m => m.ResolvedRootUserSam == sam,
                    m => new { m.GroupSamAccountName, Via = m.MemberType == MemberType.Group ? m.MemberSamAccountName : null }))
                .GroupBy(m => m.GroupSamAccountName, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.Select(m => m.Via).OfType<string>().Distinct(StringComparer.OrdinalIgnoreCase).ToList(), StringComparer.OrdinalIgnoreCase);

        // Members of a group also get the permissions of every group it is nested in, so walk up level by level.
        async Task<List<string>> ParentGroupsAsync(string sam)
        {
            var parents = new List<string>();
            for (var level = new List<string> { sam }; level.Count > 0;)
            {
                var current = level;
                level = (await _unitOfWork.AdGroupMembers.SelectAsync(m => m.MemberType == MemberType.Group && current.Contains(m.MemberSamAccountName), m => m.GroupSamAccountName))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Where(g => !g.Equals(sam, StringComparison.OrdinalIgnoreCase) && !parents.Contains(g, StringComparer.OrdinalIgnoreCase)).ToList();
                parents.AddRange(level);
            }
            return parents;
        }

        static AccessRowDto Row(int folderId, string path, bool broken, string account, string rights, string accessType, bool inherited,
            InheritanceFlags inheritance, PropagationFlags propagation, string self, Dictionary<string, List<string>>? nested) =>
            new(folderId, path, broken, account, account.Equals(self, StringComparison.OrdinalIgnoreCase) ? null : account, nested?.GetValueOrDefault(account),
                rights, RightsHelper.Classify(rights, inheritance), accessType, inherited, (int)(RightsHelper.Mask(rights) & RightsHelper.Selectable),
                AppliesToHelper.From(inheritance, propagation));

        async Task<Dictionary<string, string?>> Descriptions(List<string> groups) =>
            (await _unitOfWork.AdGroups.SelectAsync(g => groups.Contains(g.SamAccountName), g => new { g.SamAccountName, g.Description }))
                .ToDictionary(g => g.SamAccountName, g => g.Description, StringComparer.OrdinalIgnoreCase);

        async Task<Dictionary<string, int>> MemberCounts(List<string> groups)
        {
            var query = _unitOfWork.AdGroupMembers.GetQueryable().Where(m => groups.Contains(m.GroupSamAccountName) && m.ResolvedRootUserSam != null);
            return (await _unitOfWork.AdGroupMembers.GroupCountAsync(query, m => m.GroupSamAccountName,
                    g => new { g.Key, Count = g.Select(m => m.ResolvedRootUserSam).Distinct().Count() }))
                .ToDictionary(c => c.Key, c => c.Count, StringComparer.OrdinalIgnoreCase);
        }

        async Task<List<AccessRowDto>> AccessRows(List<string> principals, string self, Dictionary<string, List<string>>? nested)
        {
            var query = _unitOfWork.FolderPermissions.GetQueryable().Where(p => principals.Contains(p.AccountName)).OrderBy(p => p.Folder!.FullPath);
            var perms = await _unitOfWork.FolderPermissions.ToListAsync(query, p => new
            {
                p.FolderId, Path = p.Folder!.FullPath, Broken = p.Folder.IsInheritanceBroken, p.AccountName, p.FileSystemRights,
                p.AccessControlType, p.IsInherited, p.InheritanceFlags, p.PropagationFlags
            });
            return perms.Select(p => Row(p.FolderId, p.Path, p.Broken, p.AccountName, p.FileSystemRights, p.AccessControlType, p.IsInherited,
                (InheritanceFlags)p.InheritanceFlags, (PropagationFlags)p.PropagationFlags, self, nested)).ToList();
        }
    }
}
