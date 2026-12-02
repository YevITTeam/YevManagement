using FileAccess.Application.Interfaces.Repository;
using FileAccess.Application.Interfaces.Service;
using FileAccess.Infrastructure.Context;
using Shared.Infrastructure.Data;

namespace FileAccess.Infrastructure.Repositories
{
    public class FileAccessUnitOfWork : BaseUnitOfWork<FileAccessDbContext>, IFileAccessUnitOfWork
    {
        public FileAccessUnitOfWork(
            FileAccessDbContext dbContext,
            IFileServerRepository fileServers,
            ITrackedFolderRepository trackedFolders,
            IFolderPermissionRepository folderPermissions,
            IAdUserRepository adUsers,
            IAdGroupRepository adGroups,
            IAdGroupMemberRepository adGroupMembers,
            IScanScheduleRepository scanSchedules,
            IScanRunRepository scanRuns) : base(dbContext)
        {
            FileServers = fileServers;
            TrackedFolders = trackedFolders;
            FolderPermissions = folderPermissions;
            AdUsers = adUsers;
            AdGroups = adGroups;
            AdGroupMembers = adGroupMembers;
            ScanSchedules = scanSchedules;
            ScanRuns = scanRuns;
        }

        public IFileServerRepository FileServers { get; }
        public ITrackedFolderRepository TrackedFolders { get; }
        public IFolderPermissionRepository FolderPermissions { get; }
        public IAdUserRepository AdUsers { get; }
        public IAdGroupRepository AdGroups { get; }
        public IAdGroupMemberRepository AdGroupMembers { get; }
        public IScanScheduleRepository ScanSchedules { get; }
        public IScanRunRepository ScanRuns { get; }
    }
}
