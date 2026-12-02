namespace Workflow.Application.Dtos.Employees
{
    public class AttendanceSyncResultDto
    {
        public int OrgUnitsCreated { get; set; }
        public int OrgUnitsUpdated { get; set; }
        public int JobTitlesCreated { get; set; }
        public int EmployeesCreated { get; set; }
        public int EmployeesUpdated { get; set; }
        public int EmployeesDeactivated { get; set; }
        public int EmployeesLinkedToAccount { get; set; }
        public int AssignmentsAdded { get; set; }
        public int AssignmentsRemoved { get; set; }
        // Workflow employees whose login account moved to the Attendance employee holding the same UserName.
        public List<string> AccountsMovedFrom { get; set; } = new();
    }
}
