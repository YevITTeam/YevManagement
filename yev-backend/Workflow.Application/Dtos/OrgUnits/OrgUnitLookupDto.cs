namespace Workflow.Application.Dtos.OrgUnits
{
    // Flat, in tree order; Depth lets a picker indent without loading the whole tree with its members.
    public class OrgUnitLookupDto
    {
        public int Id { get; set; }
        public string Code { get; set; } = null!;
        public string NameVn { get; set; } = null!;
        public int Depth { get; set; }
    }
}
