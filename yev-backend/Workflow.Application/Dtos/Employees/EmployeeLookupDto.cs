namespace Workflow.Application.Dtos.Employees
{
    public class EmployeeLookupDto
    {
        public int Id { get; set; }
        public string EmployeeCode { get; set; } = null!;
        public string FullName { get; set; } = null!;
        // False = cannot log in, so cannot approve or create requests.
        public bool HasAccount { get; set; }
    }
}
