using FileAccess.Domain.Enums;

namespace FileAccess.Domain.Entities;

public partial class TrackedFolder
{
    public int Id { get; set; }

    public int? ParentId { get; set; }

    public string ServerIpOrHost { get; set; } = "";

    // Empty on the server node, which carries no permissions of its own.
    public string ShareName { get; set; } = "";

    public string FolderName { get; set; } = "";

    public string FullPath { get; set; } = "";

    public int DepthLevel { get; set; }

    public bool IsInheritanceBroken { get; set; }

    public ScanStatus ScanStatus { get; set; }

    public string? ErrorMessage { get; set; }

    // Last time the stored copy changed; a scan does not rewrite unchanged folders.
    public DateTime LastChangedAt { get; set; }

    // Hash of what a scan stores for the folder, so an unchanged folder costs no write.
    public long AclHash { get; set; }

    public virtual TrackedFolder? Parent { get; set; }

    public virtual ICollection<FolderPermission> Permissions { get; set; } = new List<FolderPermission>();
}
