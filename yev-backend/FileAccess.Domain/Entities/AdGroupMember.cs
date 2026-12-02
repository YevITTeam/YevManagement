using FileAccess.Domain.Enums;

namespace FileAccess.Domain.Entities;

// One row per (group, direct member, resolved end user); a nested group member also has a bare row with a null ResolvedRootUserSam.
public partial class AdGroupMember
{
    public long Id { get; set; }

    public string GroupSamAccountName { get; set; } = "";

    public string MemberSamAccountName { get; set; } = "";

    public MemberType MemberType { get; set; }

    public string? ResolvedRootUserSam { get; set; }

    public virtual AdGroup? Group { get; set; }
}
