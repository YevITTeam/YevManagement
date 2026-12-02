// Mirrors FileAccess.Application DTOs; enums travel as numbers.

export enum ScanStatus { Success = 0, AccessDenied = 1, Error = 2 }
export enum IdentityType { Group = 0, User = 1, Unknown = 2 }
export enum RightsLevel { Read = 0, Modify = 1, FullControl = 2, ReadAndExecute = 3, ListFolderContents = 4, Write = 5, Special = 6 }
export enum AppliesTo { ThisFolderOnly = 0, ThisFolderSubfoldersFiles = 1, ThisFolderSubfolders = 2, ThisFolderFiles = 3, SubfoldersFilesOnly = 4, SubfoldersOnly = 5, FilesOnly = 6 }
export enum AgentStatus { None = 0, Online = 1, Outdated = 2, WrongKey = 3, Unreachable = 4 }
export enum ScanRunStatus { Running = 0, Completed = 1, Cancelled = 2, Failed = 3, Interrupted = 4 }
export enum JobStatus { Running = 0, Succeeded = 1, Failed = 2 }
export enum JobKind { Permission = 0, Rescan = 1, Remove = 2, Group = 3 }

// ---- File servers
export interface FileServerDto {
    id: number | null;
    host: string;
    note: string | null;
    scanEnabled: boolean;
    agentUrl: string | null;
    hasAgentKey: boolean;
    agentSupportsHmac: boolean;
    agentVersion: string | null;
    agentStatus: AgentStatus;
    agentCheckedAt: string | null;
    shareCount: number;
    folderCount: number;
}

export interface SaveFileServerDto {
    host: string;
    note: string | null;
    scanEnabled: boolean;
    agentUrl: string | null;
    agentKey: string | null;
}

export interface AgentKeyDto {
    key: string;
    installCommand: string;
}

export interface SaveFileServerResultDto {
    server: FileServerDto;
    agentKey: AgentKeyDto | null;
}

// ---- Folders
export interface FolderNodeDto {
    id: number;
    name: string;
    fullPath: string;
    depth: number;
    inheritanceDisabled: boolean;
    scanStatus: ScanStatus;
    hasChildren: boolean;
    hasExplicit: boolean;
    hasDirectUser: boolean;
}

export interface FolderDetailDto {
    id: number;
    fullPath: string;
    serverIpOrHost: string;
    shareName: string;
    depthLevel: number;
    inheritanceDisabled: boolean;
    scanStatus: ScanStatus;
    errorMessage: string | null;
    lastChangedAt: string;
    viaAgent: boolean;
}

export interface EffectiveRuleDto {
    id: number;
    accountName: string;
    identityReference: string;
    identityType: IdentityType;
    rights: string;
    accessType: string;
    isInherited: boolean;
    inheritedFrom: string | null;
    level: RightsLevel;
    rightsMask: number;
    appliesTo: AppliesTo;
}

export interface GroupInfoDto {
    description: string | null;
    memberCount: number;
}

export interface FolderPermissionsDto {
    folder: FolderDetailDto;
    rules: EffectiveRuleDto[];
    directUsers: string[];
    groups: Record<string, GroupInfoDto>;
}

export interface AdvisorGroupDto {
    group: string;
    description: string | null;
    rights: string;
    inheritedFrom: string | null;
}

export interface AdvisorPrincipalDto {
    name: string;
    rights: string;
}

export interface AdvisorDto {
    requestedPath: string;
    matched: FolderNodeDto;
    exact: boolean;
    read: AdvisorGroupDto[];
    modify: AdvisorGroupDto[];
    fullControl: AdvisorGroupDto[];
    deny: AdvisorPrincipalDto[];
    directUsers: AdvisorPrincipalDto[];
}

// Password is always re-entered before a change.
export interface GrantAccessDto { principal: string; rights: number; appliesTo: AppliesTo; password: string }
export interface ChangeAccessDto { entryId: number; rights: number; appliesTo: AppliesTo; password: string }
export interface RevokeAccessDto { entryId: number; password: string }
export interface RestrictAccessDto { principal: string; rights: number; appliesTo: AppliesTo; everyoneCanOpen: boolean; password: string }
export interface SetInheritanceDto { enabled: boolean; keep: boolean; password: string }

// A change running in the background. folderId/path or group say what it touches; message is the result once it is no longer Running.
export interface JobDto {
    id: string;
    kind: JobKind;
    title: string;
    folderId: number | null;
    path: string | null;
    group: string | null;
    startedBy: string;
    startedAt: string;
    finishedAt: string | null;
    status: JobStatus;
    message: string | null;
}

// ---- Directory
export interface AdUserDto {
    samAccountName: string;
    displayName: string;
    department: string | null;
    email: string | null;
    isActive: boolean;
}

export interface AdGroupDto {
    samAccountName: string;
    groupName: string;
    description: string | null;
}

export interface AccessRowDto {
    folderId: number;
    path: string;
    inheritanceDisabled: boolean;
    principal: string;
    viaGroup: string | null;
    nestedVia: string[] | null;
    rights: string;
    level: RightsLevel;
    accessType: string;
    isInherited: boolean;
    rightsMask: number;
    appliesTo: AppliesTo;
}

// A subfolder the principal still reaches; its inherited entries are computed on request.
export interface AccessChildDto {
    folderId: number;
    path: string;
    inheritanceDisabled: boolean;
    hasChildren: boolean;
    entries: AccessRowDto[];
}

export interface MembershipDto {
    group: string;
    description: string | null;
    via: string[];
}

export interface UserAccessDto {
    user: AdUserDto;
    groups: MembershipDto[];
    access: AccessRowDto[];
}

export interface RelatedGroupDto {
    group: string;
    description: string | null;
    memberCount: number;
}

export interface GroupAccessDto {
    group: AdGroupDto;
    memberCount: number;
    children: RelatedGroupDto[];
    parents: RelatedGroupDto[];
    access: AccessRowDto[];
}

export interface GroupMemberDto {
    samAccountName: string;
    displayName: string;
    department: string | null;
    email: string | null;
    isActive: boolean;
    via: string[];
    direct: boolean;
}

export interface GroupMembersDto {
    group: string;
    description: string | null;
    groups: string[];
    members: GroupMemberDto[];
}

export interface CreateAdGroupDto { name: string; description: string | null; password: string }
export interface AdGroupMemberChangeDto { member: string; password: string }


// ---- Scans
export interface StartScanDto {
    serverIds: number[];
    paths: string[];
    maxDepth: number | null;
    directoryOnly: boolean;
    useMyAccount: boolean;
    password: string | null;
}

// Phase codes: Idle, LoadingDirectory, SavingDirectory, ScanningFolders, Finished.
export interface ScanProgressDto {
    running: boolean;
    phase: string;
    currentPath: string | null;
    message: string | null;
    warnings: string[];
    runAs: string;
    startedAt: string | null;
    finishedAt: string | null;
    folders: number;
    changed: number;
    groupsResolved: number;
    accessDenied: number;
    errors: number;
    runId: number | null;
}

export interface ScanRunDto {
    id: number;
    startedAt: string;
    finishedAt: string | null;
    status: ScanRunStatus;
    startedBy: string | null;
    runAs: string | null;
    directoryOnly: boolean;
    targets: string;
    folderCount: number;
    changedCount: number;
    removedCount: number;
    accessDeniedCount: number;
    errorCount: number;
    message: string | null;
    warnings: string | null;
}

export interface ScanStatusDto {
    progress: ScanProgressDto;
    totalFolders: number;
    users: number;
    groups: number;
    lastRun: ScanRunDto | null;
}

export interface ScanScheduleDto {
    enabled: boolean;
    days: number;
    at: string;
    maxDepth: number;
    nextRunAt: string | null;
    servers: string[];
}

export interface SaveScanScheduleDto {
    enabled: boolean;
    days: number;
    at: string;
    maxDepth: number;
}

export interface ReportRowDto {
    folderId: number;
    server: string;
    share: string;
    path: string;
    depth: number;
    inheritanceDisabled: boolean;
    status: ScanStatus;
    principal: string;
    type: string;
    rights: string;
    accessType: string;
    inherited: boolean;
}
