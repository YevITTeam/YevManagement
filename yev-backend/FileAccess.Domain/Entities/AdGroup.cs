namespace FileAccess.Domain.Entities;

public partial class AdGroup
{
    public string SamAccountName { get; set; } = "";

    public string GroupName { get; set; } = "";

    public string DistinguishedName { get; set; } = "";

    public string? Description { get; set; }
}
