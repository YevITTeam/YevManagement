using System.ComponentModel.DataAnnotations;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Directory;

public record AdUserDto(string SamAccountName, string DisplayName, string? Department, string? Email, bool IsActive);

public record AdGroupDto(string SamAccountName, string GroupName, string? Description);

// One permission entry reached by a user or group. ViaGroup is null when the entry names the principal itself.
public record AccessRowDto(
    int FolderId, string Path, bool InheritanceDisabled, string Principal, string? ViaGroup, List<string>? NestedVia,
    string Rights, RightsLevel Level, string AccessType, bool IsInherited, int RightsMask, AppliesTo AppliesTo);

// A subfolder the principal still reaches, with the entries it inherits computed on the fly (deep folders store explicit entries only).
public record AccessChildDto(int FolderId, string Path, bool InheritanceDisabled, bool HasChildren, List<AccessRowDto> Entries);

public record MembershipDto(string Group, string? Description, List<string> Via);

public record UserAccessDto(AdUserDto User, List<MembershipDto> Groups, List<AccessRowDto> Access);

public record RelatedGroupDto(string Group, string? Description, int MemberCount);

public record GroupAccessDto(
    AdGroupDto Group, int MemberCount, List<RelatedGroupDto> Children, List<RelatedGroupDto> Parents, List<AccessRowDto> Access);

// Direct is false for a user who is only in a nested group; such a user is removed from that child group instead.
public record GroupMemberDto(string SamAccountName, string DisplayName, string? Department, string? Email, bool IsActive, List<string> Via, bool Direct);

public record GroupMembersDto(string Group, string? Description, List<string> Groups, List<GroupMemberDto> Members);

public class CreateAdGroupDto
{
    [Required(ErrorMessage = "Enter a group name.")]
    [RegularExpression(@"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$", ErrorMessage = "Use 1 to 64 letters, digits, dots, dashes or underscores.")]
    public string Name { get; set; } = "";

    [MaxLength(500, ErrorMessage = "Description: max 500 characters.")]
    public string? Description { get; set; }

    [Required(ErrorMessage = "Enter your password.")]
    public string Password { get; set; } = "";
}

public class AdGroupMemberChangeDto
{
    [Required(ErrorMessage = "Choose a user or group.")]
    public string Member { get; set; } = "";

    [Required(ErrorMessage = "Enter your password.")]
    public string Password { get; set; } = "";
}

