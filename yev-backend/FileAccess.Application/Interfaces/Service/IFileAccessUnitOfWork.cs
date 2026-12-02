using FileAccess.Application.Interfaces.Repository;
using Shared.Application.Abstractions;

namespace FileAccess.Application.Interfaces.Service
{
    public interface IFileAccessUnitOfWork : IUnitOfWork
    {
        IFileServerRepository FileServers { get; }
        ITrackedFolderRepository TrackedFolders { get; }
        IFolderPermissionRepository FolderPermissions { get; }
        IAdUserRepository AdUsers { get; }
        IAdGroupRepository AdGroups { get; }
        IAdGroupMemberRepository AdGroupMembers { get; }
        IScanScheduleRepository ScanSchedules { get; }
        IScanRunRepository ScanRuns { get; }
    }
}
