using FileAccess.Application.Dtos.Directory;
using FileAccess.Application.Dtos.FileServers;
using FileAccess.Application.Dtos.Jobs;
using FileAccess.Application.Dtos.Folders;
using FileAccess.Application.Dtos.Permissions;
using FileAccess.Application.Dtos.Scans;
using Shared.Application.Wrapper;

namespace FileAccess.Application.Interfaces.Service
{
    public interface IFileServerService
    {
        // Registered servers plus hosts that only have scanned data.
        Task<List<FileServerDto>> GetAllAsync();
        Task<SaveFileServerResultDto> CreateAsync(SaveFileServerDto request, string userName);
        Task<SaveFileServerResultDto> UpdateAsync(int id, SaveFileServerDto request, string userName);
        Task<AgentKeyDto> SetAgentKeyAsync(int id, SetAgentKeyDto request, string userName);
        Task DeleteAsync(int id);
        Task<FileServerDto> CheckAgentAsync(int id);
        // Called by the background monitor for every server with an agent.
        Task CheckAllAgentsAsync(CancellationToken ct);
    }

    public interface IFolderService
    {
        Task<List<FolderNodeDto>> GetChildrenAsync(int? parentId);
        Task<List<FolderNodeDto>> SearchAsync(string? q);
        Task<FolderPermissionsDto> GetPermissionsAsync(int id);
        Task<AdvisorDto> AdviseAsync(string? path);
        Task<JobDto> RescanAsync(int id, string userName);
        Task<JobDto> RemoveAsync(int id, string userName);
    }

    public interface IDirectoryAuditService
    {
        Task<List<AdUserDto>> SearchUsersAsync(string? q);
        Task<UserAccessDto> GetUserAccessAsync(string sam, string currentUserName, string? currentFullName);
        Task<List<AdGroupDto>> SearchGroupsAsync(string? q);
        Task<GroupAccessDto> GetGroupAccessAsync(string sam);
        Task<GroupMembersDto> GetGroupMembersAsync(string sam);
        Task<List<AccessChildDto>> GetAccessChildrenAsync(string sam, bool isGroup, int folderId);
    }

    public interface IAdGroupEditService
    {
        Task<JobDto> CreateAsync(CreateAdGroupDto request, string userName);
        Task<JobDto> AddMemberAsync(string group, AdGroupMemberChangeDto request, string userName);
        Task<JobDto> RemoveMemberAsync(string group, AdGroupMemberChangeDto request, string userName);
    }

    public interface IFolderPermissionService
    {
        Task<JobDto> GrantAsync(int folderId, GrantAccessDto request, string userName);
        Task<JobDto> ChangeAsync(int folderId, ChangeAccessDto request, string userName);
        Task<JobDto> RevokeAsync(int folderId, RevokeAccessDto request, string userName);
        Task<JobDto> RestrictAsync(int folderId, RestrictAccessDto request, string userName);
        Task<JobDto> SetInheritanceAsync(int folderId, SetInheritanceDto request, string userName);
    }

    public interface IScanService
    {
        Task<ScanStatusDto> GetStatusAsync();
        Task<ScanProgressDto> StartAsync(StartScanDto request, string userName);
        void Cancel();
        Task<ScanScheduleDto> GetScheduleAsync();
        Task<ScanScheduleDto> SaveScheduleAsync(SaveScanScheduleDto request);
        Task<PagedResponse<ScanRunDto>> GetRunsAsync(int pageIndex, int pageSize);
        Task<PagedResponse<ReportRowDto>> GetReportAsync(int pageIndex, int pageSize, string? keyword);
        IAsyncEnumerable<ReportRowDto> ExportAsync(bool explicitOnly, CancellationToken ct);
        // Called every minute by the background worker.
        Task RunScheduleIfDueAsync(CancellationToken ct);
    }
}
