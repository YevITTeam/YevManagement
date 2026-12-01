// Shared by AuditTrailList and DeviceAuditHistoryPanel; labels live under Asset.AuditTrail.action<Name>.
export const auditActions = ["Create", "Update", "Delete", "Restore"] as const;

export function auditActionLabel(t: { (key: string): string; has: (key: string) => boolean }, action: string): string {
    return t.has(`action${action}`) ? t(`action${action}`) : action;
}

export const auditActionClasses: Record<string, string> = {
    Create: "border border-emerald-200 bg-emerald-50 text-emerald-600",
    Update: "border border-warn-line bg-warn-tint text-warn",
    Delete: "border border-brand-line bg-brand-tint text-danger",
    Restore: "border border-[#cfe0fb] dark:border-line bg-[#eef4ff] dark:bg-fill text-[#1d4ed8] dark:text-blue-300",
};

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
