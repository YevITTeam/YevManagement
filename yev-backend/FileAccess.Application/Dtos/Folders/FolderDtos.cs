using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Folders;

public record FolderNodeDto(
    int Id, string Name, string FullPath, int Depth, bool InheritanceDisabled, ScanStatus ScanStatus,
    bool HasChildren, bool HasExplicit, bool HasDirectUser);

public record FolderDetailDto(
    int Id, string FullPath, string ServerIpOrHost, string ShareName, int DepthLevel, bool InheritanceDisabled,
    ScanStatus ScanStatus, string? ErrorMessage, DateTime LastChangedAt, bool ViaAgent);

public record EffectiveRuleDto(
    long Id, string AccountName, string IdentityReference, IdentityType IdentityType, string Rights, string AccessType,
    bool IsInherited, string? InheritedFrom, RightsLevel Level, int RightsMask, AppliesTo AppliesTo);

public record GroupInfoDto(string? Description, int MemberCount);

public record FolderPermissionsDto(
    FolderDetailDto Folder, List<EffectiveRuleDto> Rules, List<string> DirectUsers, Dictionary<string, GroupInfoDto> Groups);

public record AdvisorGroupDto(string Group, string? Description, string Rights, string? InheritedFrom);

public record AdvisorPrincipalDto(string Name, string Rights);

public record AdvisorDto(
    string RequestedPath, FolderNodeDto Matched, bool Exact,
    List<AdvisorGroupDto> Read, List<AdvisorGroupDto> Modify, List<AdvisorGroupDto> FullControl,
    List<AdvisorPrincipalDto> Deny, List<AdvisorPrincipalDto> DirectUsers);
