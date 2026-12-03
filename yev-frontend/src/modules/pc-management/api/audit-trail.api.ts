import { api } from "@/lib/client";
import type { AuditOperationDto, AuditTrailDto } from "@/modules/pc-management/types/audit-trail.dto";
import { ApiResponse, ApiResponseWithPageNation } from "@/types/api";

// Read-only; BE writes entries on every Asset entity create/update/delete/restore. Needs Asset.AuditTrail.View.
const ENDPOINTS = {
    AUDIT_TRAIL: {
        getAuditTrailPageNation: "/AuditTrail/grid-list",
        getAuditTrailByRecord: "/AuditTrail/record",
        getOperations: "/AuditTrail/operations",
    },
} as const;

export interface GetAuditTrailPageNationParams {
    pageIndex?: number;
    pageSize?: number;
    tableName?: string;
    recordId?: number;
    // Contains-match on the affected record name.
    recordName?: string;
    action?: string;
    changedBy?: string;
    fromDate?: string;
    toDate?: string;
}

export interface GetAuditOperationsParams {
    pageIndex: number;
    pageSize: number;
    // Contains-match on any affected record name.
    keyword?: string;
    changedBy?: string;
    fromDate?: string;
    // Inclusive day.
    toDate?: string;
}

export const AuditTrailApi = {
    getOperations: async (params: GetAuditOperationsParams) => {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== "") query.set(key, String(value));
        const response = await api.get<ApiResponseWithPageNation<AuditOperationDto>>(`${ENDPOINTS.AUDIT_TRAIL.getOperations}?${query}`);
        return response.data;
    },
    getAuditTrailPageNation: async (params?: GetAuditTrailPageNationParams) => {
        const query = new URLSearchParams();
        if (params?.pageIndex) query.set("pageIndex", String(params.pageIndex));
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        if (params?.tableName) query.set("tableName", params.tableName);
        if (params?.recordId !== undefined) query.set("recordId", String(params.recordId));
        if (params?.recordName) query.set("recordName", params.recordName);
        if (params?.action) query.set("action", params.action);
        if (params?.changedBy) query.set("changedBy", params.changedBy);
        if (params?.fromDate) query.set("fromDate", params.fromDate);
        if (params?.toDate) query.set("toDate", params.toDate);
        const queryString = query.toString();
        const url = queryString
            ? `${ENDPOINTS.AUDIT_TRAIL.getAuditTrailPageNation}?${queryString}`
            : ENDPOINTS.AUDIT_TRAIL.getAuditTrailPageNation;
        const response = await api.get<ApiResponseWithPageNation<AuditTrailDto>>(url);
        return response.data;
    },
    // For a single record's History tab: unpaged, newest first.
    getAuditTrailByRecord: async (tableName: string, recordId: number) => {
        const query = new URLSearchParams({ tableName, recordId: String(recordId) });
        const response = await api.get<ApiResponse<AuditTrailDto[]>>(
            `${ENDPOINTS.AUDIT_TRAIL.getAuditTrailByRecord}?${query.toString()}`
        );
        return response.data;
    },
};

export { ENDPOINTS };
