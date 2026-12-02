using Workflow.Application.Dtos.Employees;

namespace Workflow.Application.Interfaces.Service
{
    public interface IAttendanceSyncService
    {
        Task<AttendanceSyncResultDto> SyncFromAttendanceAsync();
    }
}
