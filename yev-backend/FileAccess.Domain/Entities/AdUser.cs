namespace FileAccess.Domain.Entities;

public partial class AdUser
{
    public string SamAccountName { get; set; } = "";

    public string DisplayName { get; set; } = "";

    public string DistinguishedName { get; set; } = "";

    public string? Department { get; set; }

    public string? Email { get; set; }

    public bool IsActive { get; set; } = true;
}
