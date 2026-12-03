import type { AuditOperationDto, AuditTrailDto } from "@/modules/pc-management/types/audit-trail.dto";

// Shared by AuditTrailList, AuditOperationList and DeviceAuditHistoryPanel; labels live under Asset.AuditTrail.
export const auditActions = ["Create", "Update", "Delete", "Restore"] as const;

type Translate = { (key: string, values?: Record<string, string | number>): string; has: (key: string) => boolean };

export function auditActionLabel(t: Translate, action: string): string {
    return t.has(`action${action}`) ? t(`action${action}`) : action;
}

export const auditActionClasses: Record<string, string> = {
    Create: "border border-emerald-200 bg-emerald-50 text-emerald-600",
    Update: "border border-warn-line bg-warn-tint text-warn",
    Delete: "border border-brand-line bg-brand-tint text-danger",
    Restore: "border border-[#cfe0fb] dark:border-line bg-[#eef4ff] dark:bg-fill text-[#1d4ed8] dark:text-blue-300",
};

export type AuditRefs = Record<string, Record<string, string>>;

// Keys, hashes and job run markers mean nothing to a reader.
const hiddenAuditFields = new Set(["Id", "UserId", "Sha256", "Signature", "StoredFileName", "LastAutoDeleteRunAt", "LastLogCleanupDate"]);
const maskedAuditFields = new Set(["UsbUninstallPasswordHash"]);

export const isHiddenAuditField = (field: string) => hiddenAuditFields.has(field);

export function auditTableLabel(t: Translate, table: string): string {
    return t.has(`tables.${table}`) ? t(`tables.${table}`) : table;
}

export function auditFieldLabel(t: Translate, field: string): string {
    return t.has(`fields.${field}`) ? t(`fields.${field}`) : field;
}

export function auditFieldValue(t: Translate, table: string, field: string, value: unknown, refs?: AuditRefs): string {
    if (value === null || value === undefined || value === "") return "-";
    if (maskedAuditFields.has(field)) return t("masked");
    if (typeof value === "boolean") return t(value ? "yes" : "no");
    const ref = refs?.[field]?.[String(value)];
    if (ref) return ref;
    if (t.has(`values.${table}.${field}.${value}`)) return t(`values.${table}.${field}.${value}`);
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
        const date = new Date(value);
        return /T00:00:00(\.0+)?Z?$/.test(value) ? date.toLocaleDateString() : date.toLocaleString();
    }
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

// The row of the table the endpoint is named after (Device.Update -> Device), else the first row.
export function primaryAuditEntry(operation: AuditOperationDto): AuditTrailDto {
    const controller = operation.operation?.split(".")[0];
    return operation.entries.find((entry) => entry.tableName === controller) ?? operation.entries[0];
}

export function auditOperationLabel(t: Translate, operation: AuditOperationDto): string {
    if (operation.operation && t.has(`operations.${operation.operation}`)) return t(`operations.${operation.operation}`);
    const main = primaryAuditEntry(operation);
    return t("genericOperation", { action: auditActionLabel(t, main.action), table: auditTableLabel(t, main.tableName) });
}

export function parseAuditValues(json: string | null): Record<string, unknown> | null {
    if (!json) return null;
    try {
        return JSON.parse(json) as Record<string, unknown>;
    } catch {
        return null;
    }
}

// Bulk shape; BE may serialize keys PascalCase or camelCase, so read both and require a recordNames array.
export interface NormalizedBulkValues {
    affectedCount: number;
    recordNames: string[];
    truncated: boolean;
}

function pick<T>(source: Record<string, unknown>, ...keys: string[]): T | undefined {
    for (const key of keys) {
        if (source[key] !== undefined) return source[key] as T;
    }
    return undefined;
}

export function parseBulkAuditValues(json: string | null): NormalizedBulkValues | null {
    const parsed = parseAuditValues(json);
    if (!parsed) return null;
    const recordNames = pick<unknown>(parsed, "recordNames", "RecordNames");
    if (!Array.isArray(recordNames)) return null;
    const names = recordNames.map((name) => String(name));
    const affectedCount = pick<number>(parsed, "affectedCount", "AffectedCount") ?? names.length;
    const truncated = pick<boolean>(parsed, "truncated", "Truncated") ?? false;
    return { affectedCount, recordNames: names, truncated };
}

function formatAuditValue(value: unknown): string {
    if (value === null || value === undefined) return "-";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

export { formatAuditValue };
