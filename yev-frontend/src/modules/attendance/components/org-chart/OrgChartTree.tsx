"use client";

import { useEffect } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ChevronRight, GripVertical, Users, type LucideIcon } from "lucide-react";

import type { GroupDto, GroupLineDto } from "@/modules/attendance/types/group.dto";
import type { ProductionCatalogItemDto } from "@/modules/attendance/types/production-catalog.dto";

export type DragData =
    | { kind: "group"; group: GroupDto }
    | { kind: "pair"; group: GroupDto; pair: GroupLineDto }
    | { kind: "line"; line: ProductionCatalogItemDto };

export type DropData = { kind: "department"; departmentId: number } | { kind: "group"; group: GroupDto } | { kind: "team"; teamId: number };

export interface NodeAction {
    icon: LucideIcon;
    label: string;
    onClick: () => void;
}

export interface ChartNode {
    key: string;
    label: string;
    sub?: string;
    title?: string;
    count?: number;
    tone: "root" | "branch" | "card" | "chip";
    icon: LucideIcon;
    drag?: DragData;
    drop?: DropData;
    actions?: NodeAction[];
    defaultCollapsed?: boolean;
    // Children render as a wrapping grid of cards instead of another column, so ~100 groups stay a few rows tall.
    layout?: "cards";
    children: ChartNode[];
}

export interface TreeContext {
    isExpanded: (node: ChartNode) => boolean;
    onSetExpanded: (key: string, expanded: boolean) => void;
    dragging: DragData | null;
    accepts: (drag: DragData, drop: DropData) => boolean;
    // The hovered node and its ancestors; their boxes and connectors light up.
    path: Set<string>;
    onHover: (key: string | null) => void;
    dragLabel: string;
    peopleTitle: (count: number) => string;
}

// Shared drag/drop wiring: a folded branch also listens while dragging, so hovering it opens the way to a target inside.
function useNodeDnd(node: ChartNode, ctx: TreeContext, expanded: boolean) {
    const { setNodeRef: setDragRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
        id: `drag-${node.key}`,
        data: node.drag,
        disabled: !node.drag,
    });
    const canAccept = ctx.dragging !== null && node.drop !== undefined && ctx.accepts(ctx.dragging, node.drop);
    const hoverToOpen = ctx.dragging !== null && node.children.length > 0 && !expanded && node.tone !== "card";
    const { setNodeRef: setDropRef, isOver: isOverRaw } = useDroppable({
        id: `drop-${node.key}`,
        data: node.drop,
        disabled: !canAccept && !hoverToOpen,
    });
    const openWhileOver = isOverRaw && hoverToOpen;
    const { onSetExpanded } = ctx;
    useEffect(() => {
        if (!openWhileOver) return;
        const timer = setTimeout(() => onSetExpanded(node.key, true), 500);
        return () => clearTimeout(timer);
    }, [openWhileOver, node.key, onSetExpanded]);

    const isOver = isOverRaw && canAccept;
    const blocked = ctx.dragging !== null && node.drop !== undefined && !canAccept;
    return { setDragRef, setDropRef, setActivatorNodeRef, listeners, attributes, isDragging, isOver, canAccept, blocked };
}

function dndClasses(isOver: boolean, canAccept: boolean, isDragging: boolean, blocked: boolean) {
    const drop = isOver
        ? "!border-brand bg-brand-tint ring-2 ring-brand-ring motion-safe:scale-[1.02]"
        : canAccept
          ? "!border-brand-line border-dashed"
          : "";
    return `${drop} ${isDragging ? "opacity-30" : blocked ? "opacity-40" : ""}`;
}

function Count({ value, title }: { value?: number; title: string }) {
    if (value === undefined) return null;
    return (
        <span title={title} className="ml-auto inline-flex shrink-0 items-center gap-1 pl-2 text-xs tabular-nums text-fg-muted">
            <Users className="size-3" />
            {value.toLocaleString("vi-VN")}
        </span>
    );
}

function Actions({ actions, groupName }: { actions?: NodeAction[]; groupName: "box" | "card" }) {
    if (!actions || actions.length === 0) return null;
    const reveal =
        groupName === "box"
            ? "group-hover/box:opacity-100 group-focus-within/box:opacity-100"
            : "group-hover/card:opacity-100 group-focus-within/card:opacity-100";
    return (
        <span className={`flex shrink-0 items-center opacity-0 transition-opacity ${reveal} [@media(hover:none)]:opacity-100`}>
            {actions.map((action) => (
                <button
                    key={action.label}
                    type="button"
                    onClick={action.onClick}
                    title={action.label}
                    aria-label={action.label}
                    className="flex size-6 cursor-pointer items-center justify-center rounded-md text-fg-muted transition hover:bg-fill-strong hover:text-brand"
                >
                    <action.icon className="size-3.5" />
                </button>
            ))}
        </span>
    );
}

function GripHandle({
    activatorRef,
    listeners,
    attributes,
    label,
    groupName,
}: {
    activatorRef: (element: HTMLElement | null) => void;
    listeners: object | undefined;
    attributes: object;
    label: string;
    groupName: "box" | "card";
}) {
    const reveal = groupName === "box" ? "group-hover/box:opacity-100" : "group-hover/card:opacity-100";
    return (
        <button
            type="button"
            ref={activatorRef}
            {...listeners}
            {...attributes}
            title={label}
            aria-label={label}
            className={`flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-fg-subtle opacity-0 transition hover:bg-fill-strong hover:text-fg focus-visible:opacity-100 active:cursor-grabbing ${reveal} [@media(hover:none)]:opacity-100`}
        >
            <GripVertical className="size-3.5" />
        </button>
    );
}

// Left-to-right tree. Boxes are h-10, so every connector sits at top-5 (the box's vertical centre).
export function Branch({ node, depth, ctx }: { node: ChartNode; depth: number; ctx: TreeContext }) {
    const expanded = node.children.length > 0 && ctx.isExpanded(node);
    const pathIndex = node.children.findIndex((child) => ctx.path.has(child.key));
    return (
        <div className="flex items-start">
            <NodeBox node={node} depth={depth} ctx={ctx} expanded={expanded} />
            {expanded && node.layout === "cards" && (
                <div
                    className={`relative ml-6 min-w-[14rem] flex-1 rounded-xl border border-line-soft bg-sunken p-2 motion-safe:animate-pop-in before:absolute before:-left-6 before:top-5 before:w-6 before:border-t before:transition-colors ${
                        pathIndex >= 0 ? "before:border-brand" : "before:border-fg-faint"
                    }`}
                >
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
                        {node.children.map((child) => (
                            <Card key={child.key} node={child} ctx={ctx} />
                        ))}
                    </div>
                </div>
            )}
            {expanded && node.layout !== "cards" && (
                <div
                    className={`relative ml-6 min-w-0 flex-1 motion-safe:animate-pop-in before:absolute before:-left-6 before:top-5 before:w-6 before:border-t before:transition-colors ${
                        pathIndex >= 0 ? "before:border-brand" : "before:border-fg-faint"
                    }`}
                >
                    {node.children.map((child, index) => (
                        <div
                            key={child.key}
                            className={`relative pb-2 pl-6 last:pb-0 before:absolute before:left-0 before:top-5 before:w-6 before:border-t before:transition-colors after:absolute after:bottom-0 after:left-0 after:top-0 after:border-l after:transition-colors first:after:top-5 last:after:bottom-auto last:after:h-5 only:after:hidden ${
                                index === pathIndex ? "before:border-brand" : "before:border-fg-faint"
                            } ${index < pathIndex ? "after:border-brand" : "after:border-fg-faint"}`}
                        >
                            {/* The bus above the hovered row is lit; below it stays grey. */}
                            {index === pathIndex && index > 0 && <span className="pointer-events-none absolute left-0 top-0 h-5 border-l border-brand" />}
                            <Branch node={child} depth={depth + 1} ctx={ctx} />
                        </div>
                    ))}
                </div>
            )}
            {node.children.length > 0 && !expanded && (
                <button
                    type="button"
                    onClick={() => ctx.onSetExpanded(node.key, true)}
                    className="ml-2 mt-2 inline-flex h-6 shrink-0 cursor-pointer items-center rounded-full border border-line bg-card px-2 text-xs tabular-nums text-fg-muted transition hover:border-brand-line hover:text-brand"
                >
                    +{node.children.length}
                </button>
            )}
        </div>
    );
}

// Fixed widths per column so sibling boxes, counts and connectors line up.
const DEPTH_WIDTH = ["min-w-44", "min-w-72"];

function NodeBox({ node, depth, ctx, expanded }: { node: ChartNode; depth: number; ctx: TreeContext; expanded: boolean }) {
    const { setDragRef, setDropRef, setActivatorNodeRef, listeners, attributes, isDragging, isOver, canAccept, blocked } = useNodeDnd(node, ctx, expanded);
    const onPath = ctx.path.has(node.key);
    const Icon = node.icon;
    const toneClass =
        node.tone === "root" ? "border-brand-line bg-brand-tint" : onPath ? "border-brand-line bg-card shadow-sm" : "border-line bg-card shadow-sm";
    return (
        <div
            ref={(element) => {
                setDragRef(element);
                setDropRef(element);
            }}
            title={node.title}
            onMouseEnter={() => ctx.onHover(node.key)}
            onMouseLeave={() => ctx.onHover(null)}
            className={`group/box flex h-10 shrink-0 cursor-default items-center gap-1 whitespace-nowrap rounded-lg border pl-1 pr-1.5 transition-all duration-150 ${
                DEPTH_WIDTH[depth] ?? "min-w-72"
            } ${toneClass} ${dndClasses(isOver, canAccept, isDragging, blocked)}`}
        >
            {node.drag ? (
                <GripHandle activatorRef={setActivatorNodeRef} listeners={listeners} attributes={attributes} label={ctx.dragLabel} groupName="box" />
            ) : (
                <span className="w-1 shrink-0" />
            )}
            {node.children.length > 0 ? (
                <button
                    type="button"
                    onClick={() => ctx.onSetExpanded(node.key, !expanded)}
                    aria-expanded={expanded}
                    className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-fg-muted transition hover:bg-fill-strong hover:text-fg"
                >
                    <ChevronRight className={`size-4 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`} />
                </button>
            ) : (
                <span className="size-6 shrink-0" />
            )}
            <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-md ${
                    node.tone === "root" ? "bg-[#e3000f] text-white" : onPath ? "bg-brand-tint text-brand" : "bg-fill text-fg-muted"
                }`}
            >
                <Icon className="size-3.5" />
            </span>
            <span className={`pl-0.5 text-sm font-semibold ${onPath && node.tone !== "root" ? "text-brand" : "text-fg"}`}>{node.label}</span>
            {node.sub && <span className="font-mono text-xs text-fg-subtle">{node.sub}</span>}
            <Count value={node.count} title={ctx.peopleTitle(node.count ?? 0)} />
            <Actions actions={node.actions} groupName="box" />
        </div>
    );
}

function Card({ node, ctx }: { node: ChartNode; ctx: TreeContext }) {
    const { setDragRef, setDropRef, setActivatorNodeRef, listeners, attributes, isDragging, isOver, canAccept, blocked } = useNodeDnd(node, ctx, true);
    const onPath = ctx.path.has(node.key);
    const Icon = node.icon;
    return (
        <div
            ref={(element) => {
                setDragRef(element);
                setDropRef(element);
            }}
            onMouseEnter={() => ctx.onHover(node.key)}
            onMouseLeave={() => ctx.onHover(null)}
            className={`group/card cursor-default rounded-lg border bg-card p-1.5 shadow-sm transition-all duration-150 motion-safe:animate-pop-in ${
                onPath ? "border-brand-line" : "border-line"
            } ${dndClasses(isOver, canAccept, isDragging, blocked)}`}
        >
            <div className="flex min-h-7 items-center gap-1">
                {node.drag ? (
                    <GripHandle activatorRef={setActivatorNodeRef} listeners={listeners} attributes={attributes} label={ctx.dragLabel} groupName="card" />
                ) : (
                    <Icon className="mx-0.5 size-3.5 shrink-0 text-fg-subtle" />
                )}
                <span title={node.title} className={`min-w-0 break-words text-sm font-semibold ${onPath ? "text-brand" : "text-fg"}`}>
                    {node.label}
                </span>
                {node.sub && <span className="shrink-0 font-mono text-xs text-fg-subtle">{node.sub}</span>}
                <Count value={node.count} title={ctx.peopleTitle(node.count ?? 0)} />
                <Actions actions={node.actions} groupName="card" />
            </div>
            {node.children.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                    {node.children.map((chip) => (
                        <Chip key={chip.key} node={chip} dragLabel={ctx.dragLabel} />
                    ))}
                </div>
            )}
        </div>
    );
}

// A Line × Ca inside a card; the whole chip is the drag handle when it can move.
function Chip({ node, dragLabel }: { node: ChartNode; dragLabel: string }) {
    const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
        id: `drag-${node.key}`,
        data: node.drag,
        disabled: !node.drag,
    });
    const content = (
        <>
            <span className="text-fg">{node.label}</span>
            {node.sub && <span className="text-fg-subtle">{node.sub}</span>}
            {node.count !== undefined && <span className="tabular-nums text-fg-muted">· {node.count}</span>}
        </>
    );
    const chipClass = `inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border border-line-soft bg-sunken px-1.5 text-xs transition ${
        isDragging ? "opacity-30" : ""
    }`;
    if (!node.drag)
        return (
            <span title={node.title} className={chipClass}>
                {content}
            </span>
        );
    return (
        <button
            type="button"
            ref={(element) => {
                setNodeRef(element);
                setActivatorNodeRef(element);
            }}
            {...listeners}
            {...attributes}
            title={node.title ? `${node.title} · ${dragLabel}` : dragLabel}
            className={`${chipClass} cursor-grab touch-none hover:border-brand-line hover:bg-card active:cursor-grabbing`}
        >
            {content}
        </button>
    );
}

// The floating copy under the cursor while dragging.
export function DragPreview({ label, icon: Icon, count }: { label: string; icon: LucideIcon; count?: number }) {
    return (
        <div className="flex h-10 cursor-grabbing items-center gap-2 whitespace-nowrap rounded-lg border border-brand-line bg-card px-3 text-sm font-semibold text-fg shadow-xl motion-safe:rotate-1 motion-safe:scale-105">
            <Icon className="size-4 text-brand" />
            {label}
            {count !== undefined && (
                <span className="inline-flex items-center gap-1 text-xs font-normal tabular-nums text-fg-muted">
                    <Users className="size-3" />
                    {count}
                </span>
            )}
        </div>
    );
}
