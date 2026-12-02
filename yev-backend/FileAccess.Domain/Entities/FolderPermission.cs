using FileAccess.Domain.Enums;

namespace FileAccess.Domain.Entities;

public partial class FolderPermission
{
    public long Id { get; set; }

    public int FolderId { get; set; }

    public string IdentityReference { get; set; } = "";

    public string AccountName { get; set; } = "";

    public IdentityType IdentityType { get; set; }

    // FileSystemRights.ToString(), or a number for generic rights that have no name.
    public string FileSystemRights { get; set; } = "";

    public string AccessControlType { get; set; } = "Allow";

    public bool IsInherited { get; set; }

    public int InheritanceFlags { get; set; }

    public int PropagationFlags { get; set; }

    public virtual TrackedFolder? Folder { get; set; }
}
