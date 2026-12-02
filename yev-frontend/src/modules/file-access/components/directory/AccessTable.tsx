"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Loader2, Unlink } from "lucide-react";
import { toast } from "react-toastify";

import { Link } from "@/navigation";
import { Tabs } from "@/components/ui/Tabs";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { TableScroll } from "@/components/ui/TableScroll";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorBar, IconFlag, ListToolbar, SearchField, theadRowClassName } from "@/components/ui/ListToolbar";
import { normalizeText } from "@/lib/normalizeText";
import { useClientPage } from "@/modules/file-access/components/common/useClientPage";
import { DirectoryApi } from "@/modules/file-access/api/file-access.api";
import { getApiErrorMessage } from "@/lib/apiError";
import { AppliesTo, type AccessRowDto } from "@/modules/file-access/types/file-access.dto";
import { rightsText } from "@/modules/file-access/lib/rights";

const PASSES_DOWN = [AppliesTo.ThisFolderSubfoldersFiles, AppliesTo.ThisFolderSubfolders, AppliesTo.SubfoldersFilesOnly, AppliesTo.SubfoldersOnly];

type Entry = AccessRowDto & { sig: string };

const NOT_THIS_FOLDER = [AppliesTo.SubfoldersFilesOnly, AppliesTo.SubfoldersOnly, AppliesTo.FilesOnly];
const LEVELS: [number, string][] = [[0xf01ff, "Full control"], [0x301bf, "Modify"], [0x200a9, "Read & execute"], [0x20089, "Read"], [0x116, "Write"]];

// What the principal can actually do on the folder, like the Effective Access tab: every Allow that applies here minus every Deny.
function effective(entries: Entry[]) {
    const here = entries.filter((e) => !NOT_THIS_FOLDER.includes(e.appliesTo));
    let allow = 0;
    let deny = 0;
    for (const e of here) {
        if (e.accessType === "Deny") deny |= e.rightsMask;
        else allow |= e.rightsMask;
    }
    const mask = allow & ~deny;
    const sources = [...new Map(here.filter((e) => e.accessType !== "Deny").map((e) => [e.viaGroup ?? "", e])).values()];
    return {
        mask,
        deny,
        level: mask === 0 ? null : (LEVELS.find(([m]) => m === mask)?.[1] ?? "Special"),
        sources,
        inherited: here.length > 0 && here.every((e) => e.isInherited),
    };
}
type FolderNode = { path: string; folderId: number | null; inheritanceDisabled: boolean; entries: Entry[]; children: FolderNode[]; parent: FolderNode | null };

// Each folder appears once with all its entries, nested under its parent. Folders without entries are added only
// where two or more branches meet, so siblings granted one by one still group under their common parent.
function buildTree(rows: AccessRowDto[]) {
    const byPath = new Map<string, FolderNode>();
    for (const a of rows) {
        const key = a.path.toLowerCase();
        let node = byPath.get(key);
        if (!node) byPath.set(key, (node = { path: a.path, folderId: a.folderId, inheritanceDisabled: a.inheritanceDisabled, entries: [], children: [], parent: null }));
        const sig = [a.viaGroup, (a.nestedVia ?? []).join(), a.level, a.rightsMask, a.appliesTo, a.accessType, a.isInherited].join("|");
        if (!node.entries.some((e) => e.sig === sig)) node.entries.push({ ...a, sig });
    }

    const all = new Map(byPath);
    for (const node of byPath.values()) {
        let child = node;
        for (let p = node.path.slice(0, node.path.lastIndexOf("\\")); p.length > 2; p = p.slice(0, p.lastIndexOf("\\"))) {
            const key = p.toLowerCase();
            const seen = all.has(key);
            if (!seen) all.set(key, { path: p, folderId: null, inheritanceDisabled: false, entries: [], children: [], parent: null });
            child.parent = all.get(key)!;
            child.parent.children.push(child);
            child = child.parent;
            if (seen) break;
        }
    }

    const byName = (a: FolderNode, b: FolderNode) => a.path.localeCompare(b.path, undefined, { sensitivity: "base" });
    const squash = (node: FolderNode, parent: FolderNode | null): FolderNode => {
        if (node.entries.length === 0 && node.children.length === 1) return squash(node.children[0], parent);
        node.parent = parent;
        node.children = node.children.map((c) => squash(c, node)).sort(byName);
        return node;
    };
    const roots = [...all.values()].filter((n) => !n.parent).map((n) => squash(n, null)).sort(byName);
    const parents = [...all.values()].filter((n) => n.children.length > 0).map((n) => n.path);
    return { roots, parents, folderCount: byPath.size };
}

// Folders a user or group reaches; a null viaGroup means the principal itself is on the ACL.
// Subfolders reached only by inheritance are not stored, so they load one level at a time when a folder is opened.
export default function AccessTable({ rows, loading, error, principal }: {
    rows: AccessRowDto[];
    loading: boolean;
    error: string | null;
    principal: { kind: "users" | "groups"; sam: string };
}) {
    // Users granted directly are flagged: best practice is to grant through groups.
    const selfIsUser = principal.kind === "users";
    const t = useTranslations("FileAccessDirectory");
    const [filter, setFilter] = useState("");
    const [explicitOnly, setExplicitOnly] = useState(true);
    const [open, setOpen] = useState<Record<string, boolean>>({});
    const [loaded, setLoaded] = useState<AccessRowDto[]>([]);
    // "done" once a folder's subfolders were fetched, "none" when it has none.
    const [childState, setChildState] = useState<Record<number, "done" | "none">>({});
    const [fetching, setFetching] = useState<number | null>(null);

    // Fetched subfolders stay visible in Explicit mode too: the user opened them on purpose.
    const pick = (text: string, explicit: boolean) => {
        const term = normalizeText(text.trim());
        const byText = (r: AccessRowDto) => !term || normalizeText(r.path).includes(term);
        return [...rows.filter((r) => (!explicit || !r.isInherited) && byText(r)), ...loaded.filter(byText)];
    };

    const canFetch = (node: FolderNode) =>
        node.folderId !== null && !childState[node.folderId] && node.entries.some((e) => e.accessType !== "Deny" && PASSES_DOWN.includes(e.appliesTo));

    const toggle = async (node: FolderNode) => {
        const opening = !open[node.path];
        if (opening && canFetch(node)) {
            const folderId = node.folderId!;
            setFetching(folderId);
            try {
                const children = await DirectoryApi.getAccessChildren(principal.kind, principal.sam, folderId);
                setLoaded((current) => [...current, ...children.flatMap((c) => c.entries)]);
                setChildState((current) => ({
                    ...current,
                    [folderId]: "done",
                    ...Object.fromEntries(children.filter((c) => !c.hasChildren).map((c) => [c.folderId, "none" as const])),
                }));
            } catch (err) {
                console.error(err);
                toast.error(getApiErrorMessage(err, t("loadError")));
                return;
            } finally {
                setFetching(null);
            }
        }
        setOpen((current) => ({ ...current, [node.path]: opening }));
    };
    const { roots, parents, folderCount } = buildTree(pick(filter, explicitOnly));
    const { pageRows, resetPage, pagination } = useClientPage(roots, "page-size:file-access/components/directory/AccessTable");
    const allOpen = parents.length > 0 && parents.every((p) => open[p]);
    const openAll = (on: boolean) => setOpen(on ? Object.fromEntries(parents.map((p) => [p, true])) : {});

    const visible: { node: FolderNode; depth: number }[] = [];
    const walk = (list: FolderNode[], depth: number) =>
        list.forEach((node) => {
            visible.push({ node, depth });
            if (open[node.path]) walk(node.children, depth + 1);
        });
    walk(pageRows, 0);

    const source = (e: Entry) =>
        e.viaGroup ? (
            <Link
                href={{ pathname: "/file-access/groups", query: { sam: e.viaGroup } }}
                title={e.nestedVia?.length ? t("nestedVia", { path: e.nestedVia.join(" › ") }) : undefined}
                className="text-fg hover:text-brand"
            >
                {e.viaGroup}
            </Link>
        ) : (
            <span className="text-fg-muted">{selfIsUser ? t("direct") : t("thisGroup")}</span>
        );

    const grid = "grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(9rem,0.8fr)] gap-x-4";

    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <ListToolbar
                actions={
                    <>
                        <span className="text-xs text-fg-subtle">{t("folderCount", { count: folderCount })}</span>
                        {parents.length > 0 && (
                            <button
                                type="button"
                                onClick={() => openAll(!allOpen)}
                                className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-medium text-fg-muted transition hover:bg-fill hover:text-fg"
                            >
                                {allOpen ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />}
                                {allOpen ? t("collapseAll") : t("expandAll")}
                            </button>
                        )}
                    </>
                }
            >
                <SearchField
                    value={filter}
                    onChange={(value) => {
                        setFilter(value);
                        resetPage();
                        // A filter shows matches wherever they sit, so every branch opens; clearing it folds them back.
                        setOpen(value.trim() ? Object.fromEntries(buildTree(pick(value, explicitOnly)).parents.map((p) => [p, true])) : {});
                    }}
                    onEnter={() => {}}
                    placeholder={t("filterPath")}
                    wide
                />
                <Tabs
                    tabs={[
                        { key: "explicit", label: t("explicitOnly") },
                        { key: "all", label: t("includingInherited") },
                    ]}
                    activeKey={explicitOnly ? "explicit" : "all"}
                    onChange={(key) => {
                        setExplicitOnly(key === "explicit");
                        resetPage();
                    }}
                />
            </ListToolbar>
            <ErrorBar message={error} />
            <TableScroll className="relative">
                <div className={`${grid} sticky top-0 z-10 px-4 py-2.5 ${theadRowClassName}`}>
                    <span>{t("colPath")}</span>
                    <span>{t("colSource")}</span>
                    <span>{t("colAccess")}</span>
                </div>
                {loading ? (
                    <div className="space-y-2 p-4">
                        <Skeleton className="h-5 w-full" />
                        <Skeleton className="h-5 w-3/4" />
                        <Skeleton className="h-5 w-5/6" />
                    </div>
                ) : visible.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-fg-muted">{t("noAccess")}</p>
                ) : (
                    visible.map(({ node, depth }) => {
                        const isOpen = !!open[node.path];
                        const expandable = node.children.length > 0 || canFetch(node);
                        const access = effective(node.entries);
                        const label = node.parent ? node.path.slice(node.parent.path.length + 1) : node.path;
                        const inheritedOnly = node.entries.length > 0 && node.entries.every((e) => e.isInherited);
                        return (
                            <div key={node.path} className={`${grid} border-b border-line-soft px-4 py-2 text-sm hover:bg-hover`}>
                                <div className="flex min-w-0 items-start gap-1" style={{ paddingLeft: depth * 20 }}>
                                    <button
                                        type="button"
                                        onClick={() => toggle(node)}
                                        aria-expanded={expandable ? isOpen : undefined}
                                        aria-label={isOpen ? t("collapse") : t("expand")}
                                        disabled={!expandable || fetching !== null}
                                        className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-subtle transition hover:bg-fill disabled:pointer-events-none"
                                    >
                                        {fetching !== null && fetching === node.folderId ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            expandable && (isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />)
                                        )}
                                    </button>
                                    <div className="min-w-0 pt-0.5">
                                        <div className="flex items-center gap-1.5">
                                            {node.folderId !== null ? (
                                                <Link
                                                    href={{ pathname: "/file-access", query: { folder: String(node.folderId) } }}
                                                    title={node.path}
                                                    className={`break-all font-medium hover:text-brand ${inheritedOnly ? "text-fg-muted" : "text-fg"}`}
                                                >
                                                    {label}
                                                </Link>
                                            ) : (
                                                <span title={node.path} className="break-all text-fg-muted">
                                                    {label}
                                                </span>
                                            )}
                                            {node.inheritanceDisabled && <IconFlag icon={Unlink} label={t("inheritanceDisabled")} tone="neutral" />}
                                        </div>
                                        {node.children.length > 0 && !isOpen && <div className="text-xs text-fg-subtle">{t("foldersInside", { count: node.children.length })}</div>}
                                    </div>
                                </div>
                                <div className="min-w-0 pt-0.5">
                                    {access.sources.map((e, i) => (
                                        <span key={e.sig}>
                                            {i > 0 && <span className="text-fg-subtle">, </span>}
                                            {source(e)}
                                        </span>
                                    ))}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 pt-0.5">
                                    {access.level ? (
                                        <span className="font-medium text-fg" title={rightsText(access.mask, access.level)}>
                                            {access.level}
                                        </span>
                                    ) : (
                                        node.entries.length > 0 && <span className="text-fg-subtle">{t("noAccessHere")}</span>
                                    )}
                                    {access.deny > 0 && (
                                        <span title={rightsText(access.deny, "Deny")}>
                                            <Badge variant="danger">Deny</Badge>
                                        </span>
                                    )}
                                    {access.inherited && <span className="text-xs text-fg-subtle">{t("inherited")}</span>}
                                </div>
                            </div>
                        );
                    })
                )}
            </TableScroll>
            <Pagination {...pagination} disabled={loading} />
        </section>
    );
}
