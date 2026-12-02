import { useState } from "react";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";

// Pages a list that is already loaded; a group like Domain Users has thousands of members.
export function useClientPage<T>(rows: T[], storageKey: string) {
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = usePersistedState(storageKey, 50);
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const pageIndex = Math.min(page, totalPages);
    const from = (pageIndex - 1) * pageSize;
    const pageRows = rows.slice(from, from + pageSize);

    return {
        pageRows,
        resetPage: () => setPage(1),
        pagination: {
            pageIndex,
            totalPages,
            onPageChange: setPage,
            pageSize,
            onPageSizeChange: setPageSize,
            summary: rows.length === 0 ? "0" : `${from + 1}–${from + pageRows.length} / ${rows.length.toLocaleString()}`,
            compactSummary: rows.length.toLocaleString(),
        },
    };
}
