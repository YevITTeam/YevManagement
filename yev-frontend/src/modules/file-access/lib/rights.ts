import { AppliesTo, RightsLevel } from "@/modules/file-access/types/file-access.dto";

// Permission names stay as on the Windows Security tab (IT reads them there); they are not translated.
export const RIGHTS: [number, string][] = [
    [0x20, "Traverse folder / Execute file"], [0x1, "List folder / Read data"], [0x80, "Read attributes"], [0x8, "Read extended attributes"],
    [0x2, "Create files / Write data"], [0x4, "Create folders / Append data"], [0x100, "Write attributes"], [0x10, "Write extended attributes"],
    [0x40, "Delete subfolders and files"], [0x10000, "Delete"], [0x20000, "Read permissions"], [0x40000, "Change permissions"], [0x80000, "Take ownership"],
];

export const PRESETS: [string, number][] = [
    ["Full control", 0xF01FF], ["Modify", 0x301BF], ["Read & execute", 0x200A9], ["Read", 0x20089], ["Write", 0x116], ["Traverse & list", 0xA9],
];

export const MODIFY_MASK = 0x301BF;
export const READ_EXECUTE_MASK = 0x200A9;

export const LEVEL_NAMES: Record<RightsLevel, string> = {
    [RightsLevel.Read]: "Read",
    [RightsLevel.Modify]: "Modify",
    [RightsLevel.FullControl]: "Full control",
    [RightsLevel.ReadAndExecute]: "Read & execute",
    [RightsLevel.ListFolderContents]: "List folder contents",
    [RightsLevel.Write]: "Write",
    [RightsLevel.Special]: "Special",
};

export const APPLIES_NAMES: Record<AppliesTo, string> = {
    [AppliesTo.ThisFolderOnly]: "This folder only",
    [AppliesTo.ThisFolderSubfoldersFiles]: "This folder, subfolders and files",
    [AppliesTo.ThisFolderSubfolders]: "This folder and subfolders",
    [AppliesTo.ThisFolderFiles]: "This folder and files",
    [AppliesTo.SubfoldersFilesOnly]: "Subfolders and files only",
    [AppliesTo.SubfoldersOnly]: "Subfolders only",
    [AppliesTo.FilesOnly]: "Files only",
};

// The individual rights behind a mask, for the hover text of a Special entry.
export const rightsText = (mask: number, fallback: string) =>
    mask ? RIGHTS.filter(([bit]) => mask & bit).map(([, name]) => name).join(", ") : fallback;

// "Applies to" is only worth showing when it differs from the Windows default.
export const scopeText = (appliesTo: AppliesTo) => (appliesTo === AppliesTo.ThisFolderSubfoldersFiles ? "" : APPLIES_NAMES[appliesTo]);

export const FILE_ACCESS_PERMISSIONS = {
    view: "FileAccess.Folder.View",
    scan: "FileAccess.Scan.Run",
    folderEdit: "FileAccess.Folder.Edit",
    groupEdit: "FileAccess.Group.Edit",
    settings: "FileAccess.Setting.Manage",
} as const;
