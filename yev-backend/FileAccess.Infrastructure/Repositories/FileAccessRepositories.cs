using System.Runtime.CompilerServices;
using FileAccess.Application.Dtos.Scans;
using FileAccess.Application.Interfaces.Repository;
using FileAccess.Domain.Entities;
using FileAccess.Infrastructure.Context;
using Microsoft.EntityFrameworkCore;
using Shared.Infrastructure.Repositories;

namespace FileAccess.Infrastructure.Repositories
{
    public class FileServerRepository : GenericRepository<FileServer, FileAccessDbContext>, IFileServerRepository
    {
        public FileServerRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }

    public class TrackedFolderRepository : GenericRepository<TrackedFolder, FileAccessDbContext>, ITrackedFolderRepository
    {
        public TrackedFolderRepository(FileAccessDbContext dbContext) : base(dbContext) { }

        public async Task<List<int>> SearchIdsByNameAsync(IReadOnlyList<string> words, int take)
        {
            // Quotes and wildcards are full-text syntax, so they are stripped from what the user typed.
            var terms = words.Select(w => new string(w.Where(c => c != '"' && c != '*').ToArray())).Where(w => w.Length > 0).Select(w => $"\"{w}*\"").ToList();
            if (terms.Count == 0) return [];
            var condition = string.Join(" AND ", terms);
            return await _dbSet.AsNoTracking().Where(f => EF.Functions.Contains(f.FolderName, condition)).Select(f => f.Id).Take(take).ToListAsync();
        }

        public async Task<int> DeleteTreeAsync(string root)
        {
            // A share with a million folders takes minutes; the default 30 s would stop halfway.
            _dbContext.Database.SetCommandTimeout(TimeSpan.FromMinutes(30));
            await using var tx = await _dbContext.Database.BeginTransactionAsync();
            var prefix = root + "\\";
            await _dbContext.FolderPermissions.Where(p => p.Folder!.FullPath == root || p.Folder.FullPath.StartsWith(prefix)).ExecuteDeleteAsync();
            // One statement removes parents and children together, which the self-referencing FK allows.
            var removed = await _dbSet.Where(f => f.FullPath == root || f.FullPath.StartsWith(prefix)).ExecuteDeleteAsync();
            await tx.CommitAsync();
            return removed;
        }

        public async IAsyncEnumerable<ReportRowDto> StreamReportAsync(bool explicitOnly, [EnumeratorCancellation] CancellationToken ct)
        {
            _dbContext.Database.SetCommandTimeout(TimeSpan.FromMinutes(30));
            var rows = explicitOnly
                ? _dbContext.FolderPermissions.AsNoTracking().Where(p => !p.IsInherited).OrderBy(p => p.Folder!.FullPath)
                    .Select(p => new ReportRowDto(p.FolderId, p.Folder!.ServerIpOrHost, p.Folder.ShareName, p.Folder.FullPath, p.Folder.DepthLevel,
                        p.Folder.IsInheritanceBroken, p.Folder.ScanStatus, p.IdentityReference, p.IdentityType.ToString(), p.FileSystemRights, p.AccessControlType, p.IsInherited))
                : _dbSet.AsNoTracking().SelectMany(f => f.Permissions.DefaultIfEmpty(), (f, p) => new { f, p }).OrderBy(x => x.f.FullPath)
                    .Select(x => new ReportRowDto(x.f.Id, x.f.ServerIpOrHost, x.f.ShareName, x.f.FullPath, x.f.DepthLevel, x.f.IsInheritanceBroken, x.f.ScanStatus,
                        x.p == null ? "" : x.p.IdentityReference, x.p == null ? "" : x.p.IdentityType.ToString(), x.p == null ? "" : x.p.FileSystemRights,
                        x.p == null ? "" : x.p.AccessControlType, x.p != null && x.p.IsInherited));
            await foreach (var row in rows.AsAsyncEnumerable().WithCancellation(ct)) yield return row;
        }
    }

    public class FolderPermissionRepository : GenericRepository<FolderPermission, FileAccessDbContext>, IFolderPermissionRepository
    {
        public FolderPermissionRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }

    public class AdUserRepository : GenericRepository<AdUser, FileAccessDbContext>, IAdUserRepository
    {
        public AdUserRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }

    public class AdGroupRepository : GenericRepository<AdGroup, FileAccessDbContext>, IAdGroupRepository
    {
        public AdGroupRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }

    public class AdGroupMemberRepository : GenericRepository<AdGroupMember, FileAccessDbContext>, IAdGroupMemberRepository
    {
        public AdGroupMemberRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }

    public class ScanScheduleRepository : GenericRepository<ScanSchedule, FileAccessDbContext>, IScanScheduleRepository
    {
        public ScanScheduleRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }

    public class ScanRunRepository : GenericRepository<ScanRun, FileAccessDbContext>, IScanRunRepository
    {
        public ScanRunRepository(FileAccessDbContext dbContext) : base(dbContext) { }
    }
}
