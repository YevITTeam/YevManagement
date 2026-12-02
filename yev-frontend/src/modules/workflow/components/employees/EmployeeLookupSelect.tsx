"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { normalizeText } from "@/lib/normalizeText";
import { EmployeeApi } from "@/modules/workflow/api/employee.api";
import type { EmployeeLookupDto } from "@/modules/workflow/types/employee.dto";

interface EmployeeLookupSelectProps {
    value: number | "";
    onChange: (value: number | "", employee: EmployeeLookupDto | null) => void;
    placeholder?: string;
    ariaLabel?: string;
    disabled?: boolean;
    triggerClassName?: string;
    // Approvers and requesters must be able to log in; others are listed but cannot be picked.
    requireAccount?: boolean;
    excludeIds?: number[];
}

// Searches the server as the user types: the company has thousands of employees, too many to load into one dropdown.
export default function EmployeeLookupSelect({
    value,
    onChange,
    placeholder,
    ariaLabel,
    disabled,
    triggerClassName,
    requireAccount,
    excludeIds,
}: EmployeeLookupSelectProps) {
    const t = useTranslations("Workflow.Employee");
    const [keyword, setKeyword] = useState("");
    const [results, setResults] = useState<EmployeeLookupDto[]>([]);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        let cancelled = false;
        EmployeeApi.lookup(keyword || undefined, typeof value === "number" ? [value] : [])
            .then((data) => {
                if (!cancelled) setResults(data);
            })
            .catch(() => {
                if (!cancelled) setResults([]);
            });
        return () => {
            cancelled = true;
        };
    }, [keyword, value]);

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const options = useMemo<SelectOption[]>(() => {
        const excluded = new Set(excludeIds ?? []);
        return results
            .filter((e) => e.id === value || !excluded.has(e.id))
            .filter((e) => e.id === value || !requireAccount || e.hasAccount)
            .map((e) => {
                const raw = `${e.employeeCode} ${e.fullName}`;
                const label = `${e.employeeCode} · ${e.fullName}${requireAccount && !e.hasAccount ? ` (${t("noAccount")})` : ""}`;
                return { value: e.id, label, searchText: `${raw.toLowerCase()} ${normalizeText(raw)}` };
            });
    }, [results, excludeIds, requireAccount, value, t]);

    const handleQuery = (query: string) => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setKeyword(query.trim()), 300);
    };

    return (
        <SearchableSelect
            options={options}
            value={value}
            onChange={(v) => onChange(v, typeof v === "number" ? results.find((e) => e.id === v) ?? null : null)}
            onQueryChange={handleQuery}
            placeholder={placeholder ?? t("searchPlaceholder")}
            ariaLabel={ariaLabel}
            disabled={disabled}
            triggerClassName={triggerClassName}
        />
    );
}
