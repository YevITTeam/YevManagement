namespace Shared.Application.Interfaces
{
    // Lets Workflow mirror Attendance's organization (the source of truth for people) without referencing Attendance.Application.
    public interface IAttendanceOrgDirectoryService
    {
        // Units are non-deleted only; employees include deleted/resigned ones as inactive so the mirror can deactivate them.
        Task<AttendanceOrgSnapshot> GetSnapshotAsync();
    }

    public record AttendanceOrgSnapshot(
        IReadOnlyList<AttendanceWorkshopInfo> Workshops,
        IReadOnlyList<AttendanceDepartmentInfo> Departments,
        IReadOnlyList<AttendanceGroupInfo> Groups,
        IReadOnlyList<AttendanceJobTitleInfo> JobTitles,
        IReadOnlyList<AttendanceEmployeeInfo> Employees,
        IReadOnlyList<AttendanceApprovalScopeInfo> ApprovalScopes);

    public record AttendanceWorkshopInfo(int Id, string Code, string NameVn, string? NameJp);

    public record AttendanceDepartmentInfo(int Id, string Code, string NameVn, string? NameJp);

    public record AttendanceGroupInfo(int Id, string Code, string NameVn, string? NameJp, int DepartmentId, int WorkshopId);

    // RankOrder: larger = higher. TerminalLevel: 0 None, 1 DepartmentManager, 2 WorkshopManager, 3 GeneralDirector.
    public record AttendanceJobTitleInfo(int Id, string Code, string Name, int RankOrder, int TerminalLevel);

    public record AttendanceEmployeeInfo(
        int Id, string Code, string FullName, string? UserName, int? GroupId, int? DepartmentId, int? JobTitleId, bool IsActive);

    // (Workshop, Department) pairs a DepartmentManager approves.
    public record AttendanceApprovalScopeInfo(int EmployeeId, int WorkshopId, int DepartmentId);
}
