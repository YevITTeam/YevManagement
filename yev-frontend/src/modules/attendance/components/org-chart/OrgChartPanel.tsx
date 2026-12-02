"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { toast } from "react-toastify";
import { useLocale, useTranslations } from "next-intl";
import { DndContext, DragOverlay, PointerSensor, pointerWithin, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { Building2, ChevronsDownUp, ChevronsUpDown, Clock3, Factory, Layers, Pencil, Plus, Rows3, Search, UsersRound, X } from "lucide-react";

import { WorkshopApi } from "@/modules/attendance/api/workshop.api";
import { DepartmentApi } from "@/modules/attendance/api/department.api";
import { GroupApi, type CreateUpdateGroupDto } from "@/modules/attendance/api/group.api";
import { ProductionCatalogApi } from "@/modules/attendance/api/production-catalog.api";
import type { WorkshopDto } from "@/modules/attendance/types/workshop.dto";
import type { DepartmentDto } from "@/modules/attendance/types/department.dto";
import type { GroupDto, GroupLineDto } from "@/modules/attendance/types/group.dto";
import type { ProductionCatalogItemDto, ProductionCatalogKind, SaveProductionCatalogItemDto } from "@/modules/attendance/types/production-catalog.dto";
import { localeName } from "@/modules/attendance/lib/bilingual";
import { useAuth } from "@/modules/auth/context/AuthContext";
import { hasPermission } from "@/modules/auth/lib/permissions";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";
import { usePersistedState } from "@/modules/common/hooks/usePersistedState";
import { normalizeText } from "@/lib/normalizeText";
import { getApiErrorMessage } from "@/lib/apiError";
import { Tabs } from "@/components/ui/Tabs";
import { ErrorBar } from "@/components/ui/ListToolbar";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import GroupForm, { type GroupFormValues } from "../groups/GroupForm";
import ProductionCatalogForm from "../production-catalogs/ProductionCatalogForm";
import type { ListHandle, ListToolbarProps } from "../list-toolbar";
import { useDragScroll } from "@/modules/common/hooks/useDragScroll";
import { useFitViewport } from "@/components/ui/TableScroll";
import { Branch, DragPreview, type ChartNode, type DragData, type DropData, type TreeContext } from "./OrgChartTree";

type View = "org" | "line";

interface ChartData {
    workshops: WorkshopDto[];
    departments: DepartmentDto[];
    groups: GroupDto[];
    lines: ProductionCatalogItemDto[];
    teams: ProductionCatalogItemDto[];
}

interface PendingMove {
    title: string;
    message: string;
    apply: (data: ChartData) => ChartData;
    run: () => Promise<unknown>;
}

const samePair = (a: GroupLineDto, b: GroupLineDto) => a.productionLineId === b.productionLineId && a.shiftTeamId === b.shiftTeamId;
const sum = (values: (number | null | undefined)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0);
const byLabel = (a: ChartNode, b: ChartNode) => a.label.localeCompare(b.label, "vi");

function toSave(group: GroupDto, override: Partial<CreateUpdateGroupDto> = {}): CreateUpdateGroupDto {
    return {
        groupNameVn: group.groupNameVn,
        groupNameJp: group.groupNameJp,
        departmentId: group.departmentId,
        workshopId: group.workshopId,
        allowEatLater: group.allowEatLater,
        lines: group.lines.map((l) => ({ productionLineId: l.productionLineId, shiftTeamId: l.shiftTeamId })),
        ...override,
    };
}

function filterTree(node: ChartNode, keyword: string): ChartNode | null {
    if (normalizeText(`${node.label} ${node.sub ?? ""} ${node.title ?? ""}`).includes(keyword)) return node;
    const children = node.children.map((child) => filterTree(child, keyword)).filter((child): child is ChartNode => child !== null);
    return children.length > 0 ? { ...node, children } : null;
}

function branchKeys(node: ChartNode, keys: string[] = []) {
    if (node.children.length > 0 && node.tone !== "card") keys.push(node.key);
    node.children.forEach((child) => branchKeys(child, keys));
    return keys;
}

// Keys from the root down to `key`, or empty when it is not in the tree.
function pathTo(node: ChartNode, key: string): string[] {
    if (node.key === key) return [key];
    for (const child of node.children) {
        const rest = pathTo(child, key);
        if (rest.length > 0) return [node.key, ...rest];
    }
    return [];
}

// Block diagram of the catalog with drag-and-drop moves: by organisation (department → group → Line × Ca)
// or by production (team → line → Ca and its group).
const OrgChartPanel = forwardRef<ListHandle, ListToolbarProps>(function OrgChartPanel({ onLoadingChange }, ref) {
    const t = useTranslations("Attendance.OrgChart");
    const tCategory = useTranslations("Attendance.CategoryManagement");
    const tCommon = useTranslations("Common");
    const locale = useLocale();
    const { user } = useAuth();
    const canEditGroup = hasPermission(user, "Attendance.Group.Update");
    const canCreateGroup = hasPermission(user, "Attendance.Group.Create");
    const canManageCatalog = hasPermission(user, "Attendance.ProductionCatalog.Manage");

    const [data, setData] = useState<ChartData | null>(null);
    const [storedView, setView] = usePersistedState<View>("ot-org-chart-view", "org");
    const view: View = canManageCatalog ? storedView : "org";
    const [storedWorkshopId, setWorkshopId] = usePersistedState<number>("ot-org-chart-workshop", 0);
    const [search, setSearch] = useState("");
    const [expandedOverride, setExpandedOverride] = useState<Map<string, boolean>>(() => new Map());
    const [dragging, setDragging] = useState<DragData | null>(null);
    const [pending, setPending] = useState<PendingMove | null>(null);
    const [groupForm, setGroupForm] = useState<{ mode: "create" | "edit"; initial: GroupDto } | null>(null);
    const [catalogForm, setCatalogForm] = useState<{ kind: ProductionCatalogKind; item: ProductionCatalogItemDto } | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [hovered, setHovered] = useState<string | null>(null);
    const [scrollRef, onScrollMouseDown] = useDragScroll<HTMLDivElement>();
    const maxHeight = useFitViewport(scrollRef);

    const { isLoading, error, refetch } = useFetchEffect<ChartData>(
        async () => {
            const emptyPage = { data: [] as ProductionCatalogItemDto[] };
            const [workshops, departments, groups, lines, teams] = await Promise.all([
                WorkshopApi.getAllWorkshops(),
                DepartmentApi.getAllDepartments(),
                GroupApi.getAllGroups(),
                canManageCatalog ? ProductionCatalogApi.getPage("Line", { pageIndex: 1, pageSize: 1000 }) : emptyPage,
                canManageCatalog ? ProductionCatalogApi.getPage("Team", { pageIndex: 1, pageSize: 1000 }) : emptyPage,
            ]);
            return { workshops, departments, groups, lines: lines.data, teams: teams.data };
        },
        [canManageCatalog],
        setData,
        t("loadError")
    );

    useEffect(() => {
        onLoadingChange?.(isLoading);
    }, [isLoading, onLoadingChange]);

    useImperativeHandle(ref, () => ({ refresh: refetch, openCreate: () => {} }));

    const setExpanded = useCallback(
        (key: string, value: boolean) => setExpandedOverride((current) => new Map(current).set(key, value)),
        []
    );

    const workshops = data?.workshops ?? [];
    const workshop = workshops.find((w) => w.id === storedWorkshopId) ?? workshops[0];
    const nameOf = (vn: string | null | undefined, jp: string | null | undefined) => localeName(locale, vn, jp)[0];
    const groupName = (g: GroupDto) => nameOf(g.groupNameVn, g.groupNameJp);
    const departmentName = (id: number) => {
        const d = data?.departments.find((x) => x.id === id);
        return d ? nameOf(d.departmentNameVn, d.departmentNameJp) : "";
    };
    const pairLabel = (p: GroupLineDto) => `${p.lineCode ?? ""} · ${p.shiftTeamCode ?? ""}`;

    const buildOrgTree = (source: ChartData, ws: WorkshopDto): ChartNode => {
        const groups = source.groups.filter((g) => g.workshopId === ws.id);
        const departments = source.departments.map((d): ChartNode => {
            const children = groups
                .filter((g) => g.departmentId === d.id)
                .map((g): ChartNode => ({
                    key: `g${g.id}`,
                    label: groupName(g),
                    title: g.groupCode,
                    count: sum(g.lines.map((l) => l.employeeCount)),
                    tone: "card",
                    icon: UsersRound,
                    drag: canEditGroup ? { kind: "group", group: g } : undefined,
                    drop: canEditGroup ? { kind: "group", group: g } : undefined,
                    actions: canEditGroup ? [{ icon: Pencil, label: t("editGroup"), onClick: () => setGroupForm({ mode: "edit", initial: g }) }] : [],
                    children: g.lines.map((p) => ({
                        key: `p${g.id}-${p.productionLineId}-${p.shiftTeamId}`,
                        label: pairLabel(p),
                        sub: p.teamCode ?? undefined,
                        count: p.employeeCount ?? 0,
                        tone: "chip",
                        icon: Rows3,
                        drag: canEditGroup ? { kind: "pair", group: g, pair: p } : undefined,
                        children: [],
                    })),
                }))
                .sort(byLabel);
            return {
                key: `d${d.id}`,
                label: nameOf(d.departmentNameVn, d.departmentNameJp),
                sub: d.departmentCode,
                count: sum(children.map((c) => c.count)),
                tone: "branch",
                icon: Building2,
                drop: canEditGroup ? { kind: "department", departmentId: d.id } : undefined,
                defaultCollapsed: true,
                layout: "cards",
                actions: canCreateGroup
                    ? [
                          {
                              icon: Plus,
                              label: t("addGroup"),
                              onClick: () =>
                                  setGroupForm({
                                      mode: "create",
                                      initial: {
                                          id: 0,
                                          groupCode: "",
                                          groupNameVn: "",
                                          groupNameJp: null,
                                          departmentId: d.id,
                                          departmentNameVn: d.departmentNameVn,
                                          workshopId: ws.id,
                                          workshopNameVn: ws.workshopNameVn,
                                          allowEatLater: true,
                                          lines: [],
                                      },
                                  }),
                          },
                      ]
                    : [],
                children,
            };
        });
        return {
            key: `w${ws.id}`,
            label: nameOf(ws.workshopNameVn, ws.workshopNameJp),
            sub: ws.workshopCode,
            count: sum(departments.map((d) => d.count)),
            tone: "root",
            icon: Factory,
            children: departments.sort(byLabel),
        };
    };

    const buildLineTree = (source: ChartData, ws: WorkshopDto): ChartNode => {
        const groups = source.groups.filter((g) => g.workshopId === ws.id);
        const lines = source.lines.filter((l) => l.workshopId === ws.id);
        const lineNode = (l: ProductionCatalogItemDto): ChartNode => ({
            key: `l${l.id}`,
            label: l.code,
            sub: l.congDoan ?? undefined,
            title: l.nameVn ?? undefined,
            count: l.employeeCount,
            tone: "card",
            icon: Rows3,
            drag: { kind: "line", line: l },
            actions: [{ icon: Pencil, label: t("editLine"), onClick: () => setCatalogForm({ kind: "Line", item: l }) }],
            children: groups
                .flatMap((g) =>
                    g.lines
                        .filter((p) => p.productionLineId === l.id)
                        .map((p): ChartNode => ({
                            key: `c${g.id}-${l.id}-${p.shiftTeamId}`,
                            label: `${p.shiftTeamCode ?? ""} · ${groupName(g)}`,
                            title: departmentName(g.departmentId),
                            count: p.employeeCount ?? 0,
                            tone: "chip",
                            icon: Clock3,
                            children: [],
                        }))
                )
                .sort(byLabel),
        });
        const teams = source.teams
            .filter((team) => team.workshopId === ws.id)
            .map((team): ChartNode => {
                const children = lines.filter((l) => l.teamId === team.id).map(lineNode).sort(byLabel);
                return {
                    key: `t${team.id}`,
                    label: team.code,
                    title: team.nameVn ?? undefined,
                    count: sum(children.map((c) => c.count)),
                    tone: "branch",
                    icon: Layers,
                    drop: { kind: "team", teamId: team.id },
                    defaultCollapsed: true,
                    layout: "cards",
                    actions: [{ icon: Pencil, label: t("editTeam"), onClick: () => setCatalogForm({ kind: "Team", item: team }) }],
                    children,
                };
            })
            .sort(byLabel);
        const noTeam = lines.filter((l) => l.teamId === null).map(lineNode);
        if (noTeam.length > 0)
            teams.push({
                key: "t0",
                label: t("noTeam"),
                count: sum(noTeam.map((c) => c.count)),
                tone: "branch",
                icon: Layers,
                defaultCollapsed: true,
                layout: "cards",
                children: noTeam,
            });
        return {
            key: `w${ws.id}`,
            label: nameOf(ws.workshopNameVn, ws.workshopNameJp),
            sub: ws.workshopCode,
            count: sum(teams.map((team) => team.count)),
            tone: "root",
            icon: Factory,
            children: teams,
        };
    };

    const fullTree = data && workshop ? (view === "org" ? buildOrgTree(data, workshop) : buildLineTree(data, workshop)) : null;
    const keyword = normalizeText(search.trim());
    const isSearching = keyword !== "";
    const tree = fullTree && isSearching ? filterTree(fullTree, keyword) : fullTree;
    const isExpanded = (node: ChartNode) => isSearching || (expandedOverride.get(node.key) ?? !node.defaultCollapsed);
    const stats = fullTree
        ? {
              branches: fullTree.children.filter((c) => c.children.length > 0).length,
              cards: sum(fullTree.children.map((c) => c.children.length)),
              people: fullTree.count ?? 0,
          }
        : null;

    const accepts = (drag: DragData, drop: DropData) => {
        if (drag.kind === "group" && drop.kind === "department") return drop.departmentId !== drag.group.departmentId;
        if (drag.kind === "pair" && drop.kind === "group")
            return (
                drop.group.id !== drag.group.id &&
                drop.group.departmentId === drag.group.departmentId &&
                drop.group.workshopId === drag.group.workshopId &&
                !drop.group.lines.some((l) => samePair(l, drag.pair))
            );
        if (drag.kind === "line" && drop.kind === "team") return drop.teamId !== drag.line.teamId;
        return false;
    };

    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const handleDragStart = (event: DragStartEvent) => setDragging((event.active.data.current as DragData | undefined) ?? null);

    const handleDragEnd = (event: DragEndEvent) => {
        setDragging(null);
        const source = event.active.data.current as DragData | undefined;
        const target = event.over?.data.current as DropData | undefined;
        if (!data || !source || !target || !accepts(source, target)) return;

        if (source.kind === "group" && target.kind === "department") {
            const g = source.group;
            const clashes = data.groups
                .filter((o) => o.id !== g.id && o.workshopId === g.workshopId && o.departmentId === target.departmentId)
                .flatMap((o) => o.lines.filter((l) => g.lines.some((p) => samePair(p, l))).map((l) => `${pairLabel(l)} (${groupName(o)})`));
            if (clashes.length > 0) {
                toast.error(t("groupClash", { department: departmentName(target.departmentId), pairs: clashes.join(", ") }));
                return;
            }
            setPending({
                title: t("moveGroupTitle"),
                message: t("moveGroupMessage", {
                    group: groupName(g),
                    department: departmentName(target.departmentId),
                    count: sum(g.lines.map((l) => l.employeeCount)),
                }),
                apply: (d) => ({ ...d, groups: d.groups.map((x) => (x.id === g.id ? { ...x, departmentId: target.departmentId } : x)) }),
                run: () => GroupApi.updateGroup(g.id, toSave(g, { departmentId: target.departmentId })),
            });
            return;
        }

        if (source.kind === "pair" && target.kind === "group") {
            const { group: from, pair } = source;
            const to = target.group;
            const retires = from.lines.length === 1;
            const message = t("movePairMessage", { pair: pairLabel(pair), count: pair.employeeCount ?? 0, from: groupName(from), to: groupName(to) });
            setPending({
                title: t("movePairTitle"),
                message: retires ? `${message} ${t("movePairRetire", { from: groupName(from) })}` : message,
                apply: (d) => ({
                    ...d,
                    groups: d.groups
                        .filter((x) => !(retires && x.id === from.id))
                        .map((x) =>
                            x.id === from.id
                                ? { ...x, lines: x.lines.filter((l) => !samePair(l, pair)) }
                                : x.id === to.id
                                  ? { ...x, lines: [...x.lines, pair] }
                                  : x
                        ),
                }),
                run: () => GroupApi.updateGroup(to.id, toSave(to, { lines: [...to.lines, pair], takeOverLines: true })),
            });
            return;
        }

        if (source.kind === "line" && target.kind === "team") {
            const line = source.line;
            const team = data.teams.find((x) => x.id === target.teamId);
            if (!team) return;
            setPending({
                title: t("moveLineTitle"),
                message: t("moveLineMessage", { line: line.code, team: team.code, count: line.employeeCount }),
                apply: (d) => ({ ...d, lines: d.lines.map((x) => (x.id === line.id ? { ...x, teamId: team.id, teamCode: team.code } : x)) }),
                run: () =>
                    ProductionCatalogApi.update("Line", line.id, {
                        code: line.code,
                        nameVn: line.nameVn,
                        workshopId: line.workshopId,
                        teamId: team.id,
                        congDoan: line.congDoan,
                        cdMae: line.cdMae,
                        sortCode: line.sortCode,
                        staffKind: null,
                    }),
            });
        }
    };

    // The box moves at once; a failed save puts it back.
    const confirmMove = async () => {
        if (!pending || !data) return;
        const move = pending;
        const before = data;
        setPending(null);
        setData(move.apply(before));
        try {
            await move.run();
            toast.success(t("moveSuccess"));
            await refetch();
        } catch (err) {
            console.error(err);
            setData(before);
            toast.error(getApiErrorMessage(err, t("moveError")));
        }
    };

    const submitGroup = async (values: GroupFormValues) => {
        if (!groupForm) return;
        setIsSaving(true);
        try {
            if (groupForm.mode === "create") await GroupApi.createGroup(values);
            else await GroupApi.updateGroup(groupForm.initial.id, values);
            toast.success(t("saveSuccess"));
            setGroupForm(null);
            await refetch();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveError")));
        } finally {
            setIsSaving(false);
        }
    };

    const submitCatalog = async (values: SaveProductionCatalogItemDto) => {
        if (!catalogForm) return;
        setIsSaving(true);
        try {
            await ProductionCatalogApi.update(catalogForm.kind, catalogForm.item.id, values);
            toast.success(t("saveSuccess"));
            setCatalogForm(null);
            await refetch();
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("saveError")));
        } finally {
            setIsSaving(false);
        }
    };

    // The workshop root always stays open; only the branches under it fold.
    const foldKeys = tree ? tree.children.flatMap((child) => branchKeys(child)) : [];
    const path = hovered && tree && !dragging ? new Set(pathTo(tree, hovered)) : new Set<string>();
    const treeContext: TreeContext = {
        isExpanded,
        onSetExpanded: setExpanded,
        dragging,
        accepts,
        path,
        onHover: setHovered,
        dragLabel: t("dragHandle"),
        peopleTitle: (count) => t("peopleTitle", { count }),
    };

    const dragPreview = (() => {
        if (!dragging) return null;
        if (dragging.kind === "group")
            return <DragPreview icon={UsersRound} label={groupName(dragging.group)} count={sum(dragging.group.lines.map((l) => l.employeeCount))} />;
        if (dragging.kind === "pair") return <DragPreview icon={Rows3} label={pairLabel(dragging.pair)} count={dragging.pair.employeeCount ?? 0} />;
        return <DragPreview icon={Rows3} label={dragging.line.code} count={dragging.line.employeeCount} />;
    })();

    const toolButtonClassName =
        "flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 text-xs font-semibold text-fg transition hover:bg-fill-deep disabled:cursor-not-allowed disabled:opacity-50";

    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-t-xl border-b border-line bg-sunken px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    {workshops.length > 1 && (
                        <div role="radiogroup" aria-label={t("workshop")} className="inline-flex rounded-lg border border-line bg-fill p-0.5">
                            {workshops.map((w) => (
                                <button
                                    key={w.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={workshop?.id === w.id}
                                    onClick={() => setWorkshopId(w.id)}
                                    className={`h-7 cursor-pointer whitespace-nowrap rounded-md px-3 text-sm font-semibold transition ${
                                        workshop?.id === w.id ? "bg-card text-brand shadow-sm" : "text-fg-muted hover:text-fg"
                                    }`}
                                >
                                    {nameOf(w.workshopNameVn, w.workshopNameJp)}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
                        <input
                            type="text"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder={t("searchPlaceholder")}
                            aria-label={t("searchPlaceholder")}
                            className="h-8 w-56 rounded-lg border border-line bg-card pl-9 pr-8 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring"
                        />
                        {isSearching && (
                            <button
                                type="button"
                                onClick={() => setSearch("")}
                                aria-label={t("clearSearch")}
                                className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-fg-muted transition hover:bg-fill-strong hover:text-fg"
                            >
                                <X className="size-3.5" />
                            </button>
                        )}
                    </div>
                    {stats && (
                        <p className="whitespace-nowrap text-sm tabular-nums text-fg-muted">
                            {t(view === "org" ? "statsOrg" : "statsLine", {
                                branches: stats.branches,
                                cards: stats.cards,
                                people: stats.people.toLocaleString("vi-VN"),
                            })}
                        </p>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {canManageCatalog && (
                        <Tabs
                            tabs={[
                                { key: "org", label: t("viewOrganization") },
                                { key: "line", label: t("viewProduction") },
                            ]}
                            activeKey={view}
                            onChange={(key) => {
                                setView(key);
                                setExpandedOverride(new Map());
                            }}
                        />
                    )}
                    <button
                        type="button"
                        onClick={() => setExpandedOverride(new Map(foldKeys.map((key) => [key, false])))}
                        disabled={isSearching || !tree}
                        title={t("collapseAll")}
                        aria-label={t("collapseAll")}
                        className={toolButtonClassName}
                    >
                        <ChevronsDownUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setExpandedOverride(new Map(foldKeys.map((key) => [key, true])))}
                        disabled={isSearching || !tree}
                        title={t("expandAll")}
                        aria-label={t("expandAll")}
                        className={toolButtonClassName}
                    >
                        <ChevronsUpDown className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            <ErrorBar message={error} />

            {/* Fits the viewport and scrolls both ways; dragging the empty background pans it. */}
            <div
                ref={scrollRef}
                onMouseDown={onScrollMouseDown}
                style={{ maxHeight }}
                className="cursor-grab overflow-auto rounded-b-xl [scrollbar-color:var(--fg-faint)_transparent] [scrollbar-width:thin]"
            >
                {!data && isLoading && (
                    <div className="space-y-2 p-5">
                        <Skeleton className="h-10 w-44" />
                        <Skeleton className="ml-12 h-10 w-72" />
                        <Skeleton className="ml-12 h-10 w-72" />
                    </div>
                )}
                {data && !tree && <EmptyState icon={isSearching ? Search : Building2} title={isSearching ? t("noSearchResult") : t("noData")} />}

                {tree && (
                    <DndContext
                        sensors={sensors}
                        collisionDetection={pointerWithin}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onDragCancel={() => setDragging(null)}
                    >
                        <div key={`${view}-${workshop?.id}`} className="p-4 motion-safe:animate-page-in">
                            <Branch node={tree} depth={0} ctx={treeContext} />
                        </div>
                        <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>{dragPreview}</DragOverlay>
                    </DndContext>
                )}
            </div>

            <ConfirmDialog
                isOpen={pending !== null}
                title={pending?.title}
                message={pending?.message}
                approveLabel={t("moveApprove")}
                deniedLabel={tCommon("cancel")}
                onApprove={confirmMove}
                onDenied={() => setPending(null)}
            />

            <GroupForm
                isOpen={groupForm !== null}
                mode={groupForm?.mode ?? "edit"}
                initial={groupForm?.initial ?? null}
                loading={isSaving}
                onClose={() => !isSaving && setGroupForm(null)}
                onSubmit={submitGroup}
            />

            <ProductionCatalogForm
                kind={catalogForm?.kind ?? "Line"}
                kindLabel={catalogForm?.kind === "Team" ? tCategory("tabProductionTeams") : tCategory("tabProductionLines")}
                isOpen={catalogForm !== null}
                mode="edit"
                initial={catalogForm?.item ?? null}
                workshopOptions={workshops.map((w) => ({
                    value: w.id,
                    label: nameOf(w.workshopNameVn, w.workshopNameJp),
                    searchText: `${w.workshopNameVn} ${w.workshopNameJp ?? ""}`.toLowerCase(),
                }))}
                teams={data?.teams ?? []}
                loading={isSaving}
                onClose={() => !isSaving && setCatalogForm(null)}
                onSubmit={submitCatalog}
            />
        </section>
    );
});

export default OrgChartPanel;
