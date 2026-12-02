"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, User, Users, X } from "lucide-react";
import { DirectoryApi } from "@/modules/file-access/api/file-access.api";

export interface PickedPrincipal {
    sam: string;
    label: string;
    isGroup: boolean;
}

interface PrincipalPickerProps {
    value: PickedPrincipal | null;
    onChange: (value: PickedPrincipal | null) => void;
    /** Users only, groups only, or both (default). */
    kinds?: "users" | "groups" | "both";
    autoFocus?: boolean;
    id?: string;
}

// Searches the stored directory as the user types; picking fills the box, X clears it.
export default function PrincipalPicker({ value, onChange, kinds = "both", autoFocus, id }: PrincipalPickerProps) {
    const t = useTranslations("FileAccessCommon");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<PickedPrincipal[]>([]);
    const [open, setOpen] = useState(false);
    const boxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const term = query.trim();
        if (term.length < 2) return;
        // Debounced so typing a name costs one request, not one per key.
        const timer = window.setTimeout(() => {
            Promise.all([
                kinds === "groups" ? Promise.resolve(null) : DirectoryApi.searchUsers(term),
                kinds === "users" ? Promise.resolve(null) : DirectoryApi.searchGroups(term),
            ])
                .then(([users, groups]) => {
                    setResults([
                        ...(groups ?? []).map((g) => ({ sam: g.samAccountName, label: g.description ? `${g.samAccountName} · ${g.description}` : g.samAccountName, isGroup: true })),
                        ...(users ?? []).map((u) => ({ sam: u.samAccountName, label: `${u.displayName} (${u.samAccountName})`, isGroup: false })),
                    ]);
                    setOpen(true);
                })
                .catch((err) => console.error(err));
        }, 300);
        return () => window.clearTimeout(timer);
    }, [query, kinds]);

    useEffect(() => {
        const onDown = (e: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        return () => document.removeEventListener("mousedown", onDown);
    }, []);

    if (value) {
        const Icon = value.isGroup ? Users : User;
        return (
            <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-sunken px-3 text-sm">
                <Icon className="h-4 w-4 shrink-0 text-fg-muted" />
                <span className="min-w-0 flex-1 truncate font-medium text-fg" title={value.label}>{value.label}</span>
                <button
                    type="button"
                    onClick={() => onChange(null)}
                    title={t("clearPrincipal")}
                    aria-label={t("clearPrincipal")}
                    className="cursor-pointer rounded-md p-1 text-fg-muted hover:bg-fill"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
        );
    }

    return (
        <div ref={boxRef} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
            <input
                id={id}
                autoFocus={autoFocus}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => results.length > 0 && setOpen(true)}
                placeholder={kinds === "users" ? t("searchUser") : kinds === "groups" ? t("searchGroup") : t("searchPrincipal")}
                className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
            />
            {open && query.trim().length >= 2 && (
                <ul className="absolute left-0 right-0 top-full z-70 mt-1 max-h-64 overflow-y-auto rounded-lg border border-line bg-card py-1 shadow-lg motion-safe:animate-pop-in">
                    {results.length === 0 ? (
                        <li className="px-3 py-2 text-sm text-fg-subtle">{t("noMatch")}</li>
                    ) : (
                        results.map((r) => {
                            const Icon = r.isGroup ? Users : User;
                            return (
                                <li key={`${r.isGroup ? "g" : "u"}:${r.sam}`}>
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected={false}
                                        onClick={() => {
                                            onChange(r);
                                            setQuery("");
                                            setOpen(false);
                                        }}
                                        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-fg hover:bg-fill"
                                    >
                                        <Icon className="h-4 w-4 shrink-0 text-fg-muted" />
                                        <span className="truncate">{r.label}</span>
                                    </button>
                                </li>
                            );
                        })
                    )}
                </ul>
            )}
        </div>
    );
}
