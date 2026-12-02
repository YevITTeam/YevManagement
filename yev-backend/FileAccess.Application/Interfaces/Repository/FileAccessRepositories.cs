using FileAccess.Application.Dtos.Scans;
using FileAccess.Domain.Entities;
using Shared.Application.Abstractions;

namespace FileAccess.Application.Interfaces.Repository
{
    public interface IFileServerRepository : IGenericRepository<FileServer>
    {
    }

    public interface ITrackedFolderRepository : IGenericRepository<TrackedFolder>
    {
        // Full-text match on folder names: every word must start a word of the name.
        Task<List<int>> SearchIdsByNameAsync(IReadOnlyList<string> words, int take);

        // Removes a folder and everything below it from the stored data; returns how many folders went.
        Task<int> DeleteTreeAsync(string root);

        // Streams rows so an export of millions of folders never sits in memory; explicitOnly leaves out folders without explicit entries.
        IAsyncEnumerable<ReportRowDto> StreamReportAsync(bool explicitOnly, CancellationToken ct);
    }

    public interface IFolderPermissionRepository : IGenericRepository<FolderPermission>
    {
    }

    public interface IAdUserRepository : IGenericRepository<AdUser>
    {
    }

    public interface IAdGroupRepository : IGenericRepository<AdGroup>
    {
    }

    public interface IAdGroupMemberRepository : IGenericRepository<AdGroupMember>
    {
    }

    public interface IScanScheduleRepository : IGenericRepository<ScanSchedule>
    {
    }

    public interface IScanRunRepository : IGenericRepository<ScanRun>
    {
    }
}
