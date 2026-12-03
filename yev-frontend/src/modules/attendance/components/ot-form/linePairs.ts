import type { StyledSelectOption } from "@/components/ui/StyledSelect";

export interface LineCodes {
    line?: string | null;
    team?: string | null;
    shift?: string | null;
}

export const lineCodesOf = (row: { blockCodeSnapshot: string | null; teamCodeSnapshot: string | null; shiftTeamCodeSnapshot: string | null }): LineCodes => ({
    line: row.blockCodeSnapshot,
    team: row.teamCodeSnapshot,
    shift: row.shiftTeamCodeSnapshot,
});

export const employeeLineCodes = (employee: { lineCode?: string | null; teamCode?: string | null; shiftTeamCode?: string | null }): LineCodes => ({
    line: employee.lineCode,
    team: employee.teamCode,
    shift: employee.shiftTeamCode,
});

// Line × Ca is the group's unit; Team only heads the dropdown since each Line belongs to one Team.
export const linePairKey = (codes: LineCodes) => (codes.line ? `${codes.line}|${codes.shift ?? ""}` : "");

// Per-row columns and the filter only show once the rows span more than one value.
export function summarizeLinePairs(rows: LineCodes[], allLabel: string) {
    const distinct = (pick: (codes: LineCodes) => string | null | undefined) => new Set(rows.map(pick).filter(Boolean)).size;
    const pairs = new Map<string, { codes: LineCodes; count: number }>();
    for (const row of rows) {
        const key = linePairKey(row);
        if (!key) continue;
        const entry = pairs.get(key);
        if (entry) entry.count++;
        else pairs.set(key, { codes: row, count: 1 });
    }
    const sorted = [...pairs.entries()].sort(
        ([, a], [, b]) =>
            (a.codes.team ?? "").localeCompare(b.codes.team ?? "") ||
            (a.codes.line ?? "").localeCompare(b.codes.line ?? "") ||
            (a.codes.shift ?? "").localeCompare(b.codes.shift ?? "")
    );
    const options: StyledSelectOption<string>[] = [
        { value: "", label: allLabel },
        ...sorted.map(([value, { codes, count }]) => ({
            value,
            label: `${[codes.line, codes.shift].filter(Boolean).join(" · ")} (${count})`,
            group: codes.team ?? undefined,
        })),
    ];
    return {
        showLine: distinct((c) => c.line) > 1,
        showTeam: distinct((c) => c.team) > 1,
        showShift: distinct((c) => c.shift) > 1,
        filterOptions: sorted.length > 1 ? options : null,
    };
}

// A stale pick (rows reloaded without that pair) falls back to "all" instead of an empty table.
export const effectivePairFilter = (filter: string, options: StyledSelectOption<string>[] | null) =>
    options?.some((option) => option.value === filter) ? filter : "";
