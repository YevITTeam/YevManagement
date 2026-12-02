using Attendance.Application.Interfaces.Service;
using Shared.Application.Interfaces;
using Shared.Application.Services;

namespace Attendance.Application.Services
{
    // Implements IAttendanceOrgDirectoryService (Shared.Application); Scrutor wires it at host startup.
    public class AttendanceOrgDirectoryService : BaseService<IAttendanceUnitOfWork>, IAttendanceOrgDirectoryService
    {
        public AttendanceOrgDirectoryService(IAttendanceUnitOfWork unitOfWork) : base(unitOfWork) { }

        public async Task<AttendanceOrgSnapshot> GetSnapshotAsync()
        {
            var workshops = await _unitOfWork.Workshops.SelectAsync(
                x => !x.IsDeleted, x => new AttendanceWorkshopInfo(x.Id, x.WorkshopCode, x.WorkshopNameVn, x.WorkshopNameJp));
            var departments = await _unitOfWork.Departments.SelectAsync(
                x => !x.IsDeleted, x => new AttendanceDepartmentInfo(x.Id, x.DepartmentCode, x.DepartmentNameVn, x.DepartmentNameJp));
            var groups = await _unitOfWork.Groups.SelectAsync(
                x => !x.IsDeleted, x => new AttendanceGroupInfo(x.Id, x.GroupCode, x.GroupNameVn, x.GroupNameJp, x.DepartmentId, x.WorkshopId));
            var jobTitles = await _unitOfWork.JobTitles.SelectAsync(
                x => !x.IsDeleted, x => new AttendanceJobTitleInfo(x.Id, x.Code, x.Name, x.RankOrder, x.TerminalLevel));
            var employees = await _unitOfWork.Employees.SelectAsync(
                x => true, x => new AttendanceEmployeeInfo(
                    x.Id, x.Code, x.LastName + " " + x.FirstName, x.UserName, x.GroupId, x.DepartmentId, x.JobTitleId,
                    !x.IsDeleted && x.ResignedAt == null));
            var scopes = await _unitOfWork.EmployeeApprovalScopes.SelectAsync(
                x => true, x => new AttendanceApprovalScopeInfo(x.EmployeeId, x.WorkshopId, x.DepartmentId));

            return new AttendanceOrgSnapshot(workshops, departments, groups, jobTitles, employees, scopes);
        }
    }
}
