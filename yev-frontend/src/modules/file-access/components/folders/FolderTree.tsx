"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ChevronRight, Folder, FolderLock, Loader2, Server, UserRound } from "lucide-react";
import { toast } from "react-toastify";
import { useFitViewport } from "@/components/ui/TableScroll";
import { Skeleton } from "@/components/ui/Skeleton";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { getApiErrorMessage } from "@/lib/apiError";
import { FolderApi } from "@/modules/file-access/api/file-access.api";
import { ScanStatus, type FolderNodeDto } from "@/modules/file-access/types/file-access.dto";

// Lazy tree: a level is fetched the first time it is opened, so millions of stored folders never load at once.
export default function FolderTree({ selectedId, onSelect, reloadKey }: {
    selectedId: number | null;
    onSelect: (node: FolderNodeDto) => void;
    reloadKey: number;
}) {
    const t = useTranslations("FileAccessFolders");
    const [roots, setRoots] = useState<FolderNodeDto[]>([]);
    const [children, setChildren] = useState<Record<number, FolderNodeDto[]>>({});
    const [expanded, setExpanded] = useState<Set<number>>(new Set());
    const [loadingIds, setLoadingIds] = useState<Set<number>>(new Set());
    const boxRef = useRef<HTMLDivElement>(null);
    const maxHeight = useFitViewport(boxRef);

    const { isLoading } = useFetchEffect(
        () => FolderApi.getChildren(null),
        [reloadKey],
        (nodes) => {
            setRoots(nodes);
            setChildren({});
            setExpanded(new Set());
        },
        t("loadTreeFailed")
    );

    const toggle = (node: FolderNodeDto) => {
        const open = !expanded.has(node.id);
        setExpanded((prev) => {
            const next = new Set(prev);
            if (open) next.add(node.id);
            else next.delete(node.id);
            return next;
        });
        if (!open || children[node.id]) return;
        setLoadingIds((prev) => new Set(prev).add(node.id));
        FolderApi.getChildren(node.id)
            .then((nodes) => setChildren((prev) => ({ ...prev, [node.id]: nodes })))
            .catch((err) => {
                console.error(err);
                toast.error(getApiErrorMessage(err, t("loadTreeFailed")));
            })
            .finally(() => setLoadingIds((prev) => {
                const next = new Set(prev);
                next.delete(node.id);
                return next;
            }));
    };

    const renderNode = (node: FolderNodeDto, level: number) => {
        const isOpen = expanded.has(node.id);
        const isSelected = node.id === selectedId;
        const isServer = node.depth === 0;
        const Icon = isServer ? Server : node.inheritanceDisabled ? FolderLock : Folder;
        return (
            <li key={node.id}>
                <div
                    className={`group flex items-center gap-1 rounded-md pr-2 text-sm transition ${isSelected ? "bg-brand-tint text-fg" : "text-fg-muted hover:bg-fill"}`}
                    style={{ paddingLeft: `${level * 14 + 4}px` }}
                >
                    <button
                        type="button"
                        onClick={() => node.hasChildren && toggle(node)}
                        disabled={!node.hasChildren}
                        aria-label={isOpen ? t("collapse") : t("expand")}
                        className="flex h-7 w-5 shrink-0 cursor-pointer items-center justify-center text-fg-subtle disabled:cursor-default disabled:opacity-0"
                    >
                        {loadingIds.has(node.id)
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <ChevronRight className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`} />}
                    </button>
                    <button
                        type="button"
                        onClick={() => (isServer ? toggle(node) : onSelect(node))}
                        title={node.fullPath}
                        aria-current={isSelected ? "true" : undefined}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1 text-left"
                    >
                        <Icon className={`h-4 w-4 shrink-0 ${isSelected ? "text-brand" : node.hasExplicit ? "text-fg" : "text-fg-subtle"}`} />
                        <span className={`truncate ${node.hasExplicit || isServer ? "font-medium text-fg" : ""}`}>{node.name}</span>
                        {node.hasDirectUser && (
                            <UserRound className="h-3.5 w-3.5 shrink-0 text-warn" aria-label={t("directUserFlag")}>
                                <title>{t("directUserFlag")}</title>
                            </UserRound>
                        )}
                        {node.scanStatus !== ScanStatus.Success && (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-danger" aria-label={t("scanErrorFlag")}>
                                <title>{t("scanErrorFlag")}</title>
                            </AlertTriangle>
                        )}
                    </button>
                </div>
                {isOpen && children[node.id] && children[node.id].length > 0 && (
                    <ul className="motion-safe:animate-pop-in">{children[node.id].map((c) => renderNode(c, level + 1))}</ul>
                )}
            </li>
        );
    };

    return (
        <div ref={boxRef} className="overflow-auto p-2" style={{ maxHeight }}>
            {isLoading && roots.length === 0 ? (
                <div className="space-y-2 p-2">
                    {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-5 w-full" />)}
                </div>
            ) : roots.length === 0 ? (
                <p className="p-3 text-sm text-fg-subtle">{t("noScannedData")}</p>
            ) : (
                <ul>{roots.map((n) => renderNode(n, 0))}</ul>
            )}
        </div>
    );
}
