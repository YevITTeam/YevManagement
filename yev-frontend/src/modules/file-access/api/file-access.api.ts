import { api, getForBlob } from "@/lib/client";
import type { ApiResponse, ApiResponseWithPageNation } from "@/types/api";
import type {
    AccessChildDto, AdGroupDto, AdGroupMemberChangeDto, AdUserDto, AdvisorDto, AgentKeyDto, ChangeAccessDto, CreateAdGroupDto, 
    FileServerDto, FolderNodeDto, JobDto, FolderPermissionsDto, GrantAccessDto, GroupAccessDto, GroupMembersDto, ReportRowDto, RestrictAccessDto,
    RevokeAccessDto, SaveFileServerDto, SaveFileServerResultDto, SaveScanScheduleDto, ScanProgressDto, ScanRunDto, ScanScheduleDto,
    ScanStatusDto, SetInheritanceDto, StartScanDto, UserAccessDto,
} from "@/modules/file-access/types/file-access.dto";

const ENDPOINTS = {
    SERVER: {
        all: "/FileAccess/FileServer",
        byId: (id: number) => `/FileAccess/FileServer/${id}`,
        agentKey: (id: number) => `/FileAccess/FileServer/${id}/agent-key`,
        check: (id: number) => `/FileAccess/FileServer/${id}/check`,
    },
    FOLDER: {
        children: "/FileAccess/Folder/children",
        search: "/FileAccess/Folder/search",
        advisor: "/FileAccess/Folder/advisor",
        permissions: (id: number) => `/FileAccess/Folder/${id}/permissions`,
        rescan: (id: number) => `/FileAccess/Folder/${id}/rescan`,
        remove: (id: number) => `/FileAccess/Folder/${id}`,
        action: (id: number, action: "grant" | "change" | "revoke" | "restrict" | "inheritance") => `/FileAccess/Folder/${id}/${action}`,
    },
    DIRECTORY: {
        searchUsers: "/FileAccess/Directory/users/search",
        userAccess: (sam: string) => `/FileAccess/Directory/users/${encodeURIComponent(sam)}/access`,
        searchGroups: "/FileAccess/Directory/groups/search",
        groupAccess: (sam: string) => `/FileAccess/Directory/groups/${encodeURIComponent(sam)}/access`,
        accessChildren: (kind: "users" | "groups", sam: string, folderId: number) =>
            `/FileAccess/Directory/${kind}/${encodeURIComponent(sam)}/access/${folderId}/children`,
        groupMembers: (sam: string) => `/FileAccess/Directory/groups/${encodeURIComponent(sam)}/members`,
        createGroup: "/FileAccess/Directory/groups",
        addMember: (sam: string) => `/FileAccess/Directory/groups/${encodeURIComponent(sam)}/members/add`,
        removeMember: (sam: string) => `/FileAccess/Directory/groups/${encodeURIComponent(sam)}/members/remove`,
    },
    JOB: "/FileAccess/Job",
    SCAN: {
        status: "/FileAccess/Scan/status",
        start: "/FileAccess/Scan/start",
        cancel: "/FileAccess/Scan/cancel",
        schedule: "/FileAccess/Scan/schedule",
        runs: "/FileAccess/Scan/runs",
        report: "/FileAccess/Scan/report",
        export: "/FileAccess/Scan/export",
    },
} as const;

const withQuery = (url: string, params: Record<string, string | number | boolean | null | undefined>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
    const qs = query.toString();
    return qs ? `${url}?${qs}` : url;
};

export const FileServerApi = {
    getAll: async () => (await api.get<ApiResponse<FileServerDto[]>>(ENDPOINTS.SERVER.all)).data,
    create: async (data: SaveFileServerDto) => (await api.post<ApiResponse<SaveFileServerResultDto>>(ENDPOINTS.SERVER.all, data)).data,
    update: async (id: number, data: SaveFileServerDto) => (await api.put<ApiResponse<SaveFileServerResultDto>>(ENDPOINTS.SERVER.byId(id), data)).data,
    setAgentKey: async (id: number, key: string | null) => (await api.post<ApiResponse<AgentKeyDto>>(ENDPOINTS.SERVER.agentKey(id), { key })).data,
    remove: async (id: number) => (await api.delete<ApiResponse<boolean>>(ENDPOINTS.SERVER.byId(id))).data,
    check: async (id: number) => (await api.post<ApiResponse<FileServerDto>>(ENDPOINTS.SERVER.check(id))).data,
};

export const FolderApi = {
    // A null parentId returns the server nodes.
    getChildren: async (parentId: number | null) =>
        (await api.get<ApiResponse<FolderNodeDto[]>>(withQuery(ENDPOINTS.FOLDER.children, { parentId }))).data,
    search: async (q: string) => (await api.get<ApiResponse<FolderNodeDto[]>>(withQuery(ENDPOINTS.FOLDER.search, { q }))).data,
    getPermissions: async (id: number) => (await api.get<ApiResponse<FolderPermissionsDto>>(ENDPOINTS.FOLDER.permissions(id))).data,
    advise: async (path: string) => (await api.get<ApiResponse<AdvisorDto>>(withQuery(ENDPOINTS.FOLDER.advisor, { path }))).data,
    // The actions below return the whole envelope: its message is the result the user reads (what changed, whether to rescan).
    rescan: (id: number) => api.post<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.rescan(id)),
    remove: (id: number) => api.delete<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.remove(id)),
    grant: (id: number, data: GrantAccessDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.action(id, "grant"), data),
    change: (id: number, data: ChangeAccessDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.action(id, "change"), data),
    revoke: (id: number, data: RevokeAccessDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.action(id, "revoke"), data),
    restrict: (id: number, data: RestrictAccessDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.action(id, "restrict"), data),
    setInheritance: (id: number, data: SetInheritanceDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.FOLDER.action(id, "inheritance"), data),
};

export const DirectoryApi = {
    searchUsers: async (q: string) => (await api.get<ApiResponse<AdUserDto[]>>(withQuery(ENDPOINTS.DIRECTORY.searchUsers, { q }))).data,
    getUserAccess: async (sam: string) => (await api.get<ApiResponse<UserAccessDto>>(ENDPOINTS.DIRECTORY.userAccess(sam))).data,
    searchGroups: async (q: string) => (await api.get<ApiResponse<AdGroupDto[]>>(withQuery(ENDPOINTS.DIRECTORY.searchGroups, { q }))).data,
    getGroupAccess: async (sam: string) => (await api.get<ApiResponse<GroupAccessDto>>(ENDPOINTS.DIRECTORY.groupAccess(sam))).data,
    getAccessChildren: async (kind: "users" | "groups", sam: string, folderId: number) =>
        (await api.get<ApiResponse<AccessChildDto[]>>(ENDPOINTS.DIRECTORY.accessChildren(kind, sam, folderId))).data,
    getGroupMembers: async (sam: string) => (await api.get<ApiResponse<GroupMembersDto>>(ENDPOINTS.DIRECTORY.groupMembers(sam))).data,
    // Group changes return the whole envelope: its message says the change started; the job tray reports the result.
    createGroup: (data: CreateAdGroupDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.DIRECTORY.createGroup, data),
    addMember: (group: string, data: AdGroupMemberChangeDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.DIRECTORY.addMember(group), data),
    removeMember: (group: string, data: AdGroupMemberChangeDto) => api.post<ApiResponse<JobDto>>(ENDPOINTS.DIRECTORY.removeMember(group), data),
};

export const JobApi = {
    getMine: async () => (await api.get<ApiResponse<JobDto[]>>(ENDPOINTS.JOB)).data,
};

export const ScanApi = {
    getStatus: async () => (await api.get<ApiResponse<ScanStatusDto>>(ENDPOINTS.SCAN.status)).data,
    start: async (data: StartScanDto) => (await api.post<ApiResponse<ScanProgressDto>>(ENDPOINTS.SCAN.start, data)).data,
    cancel: async () => (await api.post<ApiResponse<boolean>>(ENDPOINTS.SCAN.cancel)).data,
    getSchedule: async () => (await api.get<ApiResponse<ScanScheduleDto>>(ENDPOINTS.SCAN.schedule)).data,
    saveSchedule: async (data: SaveScanScheduleDto) => (await api.put<ApiResponse<ScanScheduleDto>>(ENDPOINTS.SCAN.schedule, data)).data,
    getRuns: async (params: { pageIndex: number; pageSize: number }) =>
        (await api.get<ApiResponseWithPageNation<ScanRunDto>>(withQuery(ENDPOINTS.SCAN.runs, params))).data,
    getReport: async (params: { pageIndex: number; pageSize: number; keyword?: string }) =>
        (await api.get<ApiResponseWithPageNation<ReportRowDto>>(withQuery(ENDPOINTS.SCAN.report, params))).data,
    // Streamed CSV; explicitOnly=false exports every folder and can be millions of rows.
    exportCsv: async (explicitOnly: boolean) => getForBlob(withQuery(ENDPOINTS.SCAN.export, { explicitOnly })),
};
