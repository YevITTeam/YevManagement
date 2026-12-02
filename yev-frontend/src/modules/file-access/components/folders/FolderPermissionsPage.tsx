"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Folder, FolderSearch, RefreshCw, Search } from "lucide-react";
import { IconButton } from "@/components/ui/ListToolbar";
import { EmptyState } from "@/components/common/EmptyState";
import { useRouter, usePathname } from "@/navigation";
import { FolderApi } from "@/modules/file-access/api/file-access.api";
import { JobKind, type FolderNodeDto } from "@/modules/file-access/types/file-access.dto";
import { onJobFinished } from "@/modules/file-access/lib/jobEvents";
import FolderTree from "./FolderTree";
import FolderDetail from "./FolderDetail";

// Tree on the left, the selected folder's effective permissions on the right. ?folder=<id> opens a folder from other screens.
export default function FolderPermissionsPage() {
    const t = useTranslations("FileAccessFolders");
    const tc = useTranslations("Common");
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const selectedId = Number(params.get("folder")) || null;
    const [treeKey, setTreeKey] = useState(0);
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<FolderNodeDto[] | null>(null);
    const searchRef = useRef<HTMLDivElement>(null);

    const select = (id: number | null) => {
        router.replace(id ? `${pathname}?folder=${id}` : pathname);
        setResults(null);
    };

    // A finished removal drops the folder from the tree, and from the detail pane if it is the one open.
    useEffect(
        () =>
            onJobFinished((job) => {
                if (job.kind !== JobKind.Remove) return;
                setTreeKey((k) => k + 1);
                if (job.folderId === selectedId) router.replace(pathname);
            }),
        [selectedId, router, pathname]
    );

    // Names match by word start (full-text); a pasted \\server\share path matches by prefix.
    useEffect(() => {
        const term = query.trim();
        if (term.length < 3) return;
        const timer = window.setTimeout(() => {
            FolderApi.search(term).then(setResults).catch((err) => console.error(err));
        }, 350);
        return () => window.clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        const onDown = (e: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(e.target as Node)) setResults(null);
        };
        document.addEventListener("mousedown", onDown);
        return () => document.removeEventListener("mousedown", onDown);
    }, []);

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>
                <IconButton icon={RefreshCw} label={tc("refresh")} onClick={() => setTreeKey((k) => k + 1)} />
            </div>

            <div className="grid gap-3 lg:grid-cols-[20rem_minmax(0,1fr)]">
                <section className="rounded-xl border border-line bg-card shadow-sm">
                    <div ref={searchRef} className="relative border-b border-line p-2">
                        <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                        <input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("searchPlaceholder")}
                            title={t("searchHint")}
                            aria-label={t("searchPlaceholder")}
                            className="h-9 w-full rounded-md border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                        {results && query.trim().length >= 3 && (
                            <ul className="absolute left-2 right-2 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-line bg-card py-1 shadow-lg motion-safe:animate-pop-in">
                                {results.length === 0 ? (
                                    <li className="px-3 py-2 text-sm text-fg-subtle">{t("noSearchResult")}</li>
                                ) : (
                                    results.map((r) => (
                                        <li key={r.id}>
                                            <button
                                                type="button"
                                                onClick={() => select(r.id)}
                                                className="flex w-full cursor-pointer items-start gap-2 px-3 py-1.5 text-left hover:bg-fill"
                                            >
                                                <Folder className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm font-medium text-fg">{r.name}</span>
                                                    <span className="block break-all font-mono text-[11px] text-fg-subtle">{r.fullPath}</span>
                                                </span>
                                            </button>
                                        </li>
                                    ))
                                )}
                            </ul>
                        )}
                    </div>
                    <FolderTree selectedId={selectedId} onSelect={(n) => select(n.id)} reloadKey={treeKey} />
                </section>

                <section className="min-w-0 rounded-xl border border-line bg-card shadow-sm">
                    {selectedId ? (
                        <FolderDetail
                            key={selectedId}
                            folderId={selectedId}
                        />
                    ) : (
                        <EmptyState icon={FolderSearch} title={t("pickFolder")} />
                    )}
                </section>
            </div>
        </div>
    );
}
