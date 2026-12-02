namespace FileAccess.Domain.Enums;

public enum MemberType { User, Group }

public enum IdentityType { Group, User, Unknown }

// Names travel over the agent protocol, so they must match PermissionMatrix.Agent.
public enum ScanStatus { Success, AccessDenied, Error }

// Named like the basic permissions of the Windows Security tab; any other set of rights is Special.
public enum RightsLevel { Read, Modify, FullControl, ReadAndExecute, ListFolderContents, Write, Special }

// The "Applies to" list of Advanced Security Settings.
public enum AppliesTo { ThisFolderOnly, ThisFolderSubfoldersFiles, ThisFolderSubfolders, ThisFolderFiles, SubfoldersFilesOnly, SubfoldersOnly, FilesOnly }

// Names travel over the agent protocol, so they must match PermissionMatrix.Agent.
public enum AclOp { Grant, Change, Revoke, DisableInheritanceKeep, DisableInheritanceRemove, EnableInheritance, Restrict }

public enum AgentStatus : byte
{
    None = 0,
    Online = 1,
    // Answers but predates /version, so it cannot update itself and must be reinstalled by hand.
    Outdated = 2,
    WrongKey = 3,
    Unreachable = 4
}

public enum ScanRunStatus : byte
{
    Running = 0,
    Completed = 1,
    Cancelled = 2,
    Failed = 3,
    // The process stopped mid-scan (app pool recycle, deploy); stored folders keep their previous state.
    Interrupted = 4
}

public enum JobStatus : byte { Running, Succeeded, Failed }

public enum JobKind : byte { Permission, Rescan, Remove, Group }
