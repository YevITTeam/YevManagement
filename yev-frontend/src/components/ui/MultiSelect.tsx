"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { sortByLabel } from "@/lib/sort-options";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { useTranslations } from "next-intl";

export interface MultiSelectOption {
    value: number;
    label: string;
    /** Lowercase string matched against the search box; defaults to the lowercased label. */
    searchText?: string;
}

interface MultiSelectProps {
    options: MultiSelectOption[];
    values: number[];
    onChange: (values: number[]) => void;
    placeholder?: string;
    ariaLabel?: string;
    /** Overrides the trigger className (default size h-10). */
    triggerClassName?: string;
    disabled?: boolean;
    // Caps rendered rows for lists of thousands; typing narrows the rest.
    maxVisible?: number;
    /** Toolbar mode: selected labels go in the trigger (full list in title) instead of chips below. */
    compact?: boolean;
}

interface PanelPosition {
    top: number;
    left: number;
    width: number;
    maxHeight: number;
}

const defaultTriggerClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 pr-9 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring";

// Searchable multi-select: ticking an option keeps the panel open, and every selected option is
// shown as a removable chip under the trigger (same look as the IP chips in DeviceForm).
export function MultiSelect({ options, values, onChange, placeholder = "", ariaLabel, triggerClassName, disabled, maxVisible, compact }: MultiSelectProps) {
    const t = useTranslations("Common");
    const [query, setQuery] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const [panelPosition, setPanelPosition] = useState<PanelPosition | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const listboxId = useId();

    function computePosition(): PanelPosition | null {
        const trigger = containerRef.current;
        if (!trigger) return null;
        const rect = trigger.getBoundingClientRect();
        const margin = 8;
        const minPanelHeight = 160;
        const spaceBelow = window.innerHeight - rect.bottom - margin;
        const spaceAbove = rect.top - margin;
        const openUp = spaceBelow < minPanelHeight && spaceAbove > spaceBelow;
        const maxHeight = Math.min(360, Math.max(minPanelHeight, openUp ? spaceAbove : spaceBelow));
        const width = Math.max(rect.width, 240);
        const left = Math.min(rect.left, window.innerWidth - width - margin);
        return {
            top: openUp ? rect.top - maxHeight - 4 : rect.bottom + 4,
            left: Math.max(margin, left),
            width,
            maxHeight,
        };
    }

    // Closes on outside click, page scroll (outside the panel) and resize; the panel is portaled to <body>.
    useEffect(() => {
        if (!isOpen) return;
        function handleOutside(e: MouseEvent) {
            const target = e.target as Node;
            if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
            close();
        }
        function handleScroll(e: Event) {
            if (panelRef.current?.contains(e.target as Node)) return;
            close();
        }
        function handleResize() {
            close();
        }
        document.addEventListener("mousedown", handleOutside);
        window.addEventListener("scroll", handleScroll, true);
        window.addEventListener("resize", handleResize);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            window.removeEventListener("scroll", handleScroll, true);
            window.removeEventListener("resize", handleResize);
        };
    }, [isOpen]);

    const normalizedQuery = query.toLowerCase().trim();
    const sorted = useMemo(() => sortByLabel(options), [options]);
    const filtered =
        normalizedQuery === ""
            ? sorted
            : sorted.filter((o) => (o.searchText ?? o.label.toLowerCase()).includes(normalizedQuery));
    // Picked options lead the list, snapshotted on open so a row doesn't jump away when ticked.
    const [pinned, setPinned] = useState<number[]>([]);
    const listed = [...filtered.filter((o) => pinned.includes(o.value)), ...filtered.filter((o) => !pinned.includes(o.value))];
    const pinnedShown = listed.filter((o) => pinned.includes(o.value)).length;
    const selectedOptions = sorted.filter((o) => values.includes(o.value));
    const allSelected = options.length > 1 && selectedOptions.length === options.length;

    function open() {
        if (disabled) return;
        setPanelPosition(computePosition());
        setPinned(values);
        setIsOpen(true);
        setQuery("");
        setTimeout(() => inputRef.current?.focus(), 0);
    }

    function close() {
        setIsOpen(false);
        setQuery("");
        setPanelPosition(null);
    }

    function toggle(value: number) {
        onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);
    }

    return (
        <div>
            <div ref={containerRef} className="relative">
                <div
                    role="combobox"
                    aria-expanded={isOpen}
                    aria-controls={listboxId}
                    aria-label={ariaLabel}
                    title={compact && selectedOptions.length > 0 ? selectedOptions.map((opt) => opt.label).join(", ") : ariaLabel}
                    className={`${triggerClassName ?? defaultTriggerClassName} flex cursor-pointer items-center ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                    onClick={open}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") open();
                    }}
                    tabIndex={disabled ? -1 : 0}
                >
                    <span className={`flex-1 truncate ${values.length === 0 ? "text-fg-subtle" : ""}`}>
                        {values.length === 0 || (compact && allSelected)
                            ? placeholder
                            : compact
                              ? (selectedOptions[0]?.label ?? "")
                              : t("selectedCount", { count: values.length })}
                    </span>
                    {/* A cut-off comma list hides how many are picked; the full list stays in title. */}
                    {compact && !allSelected && selectedOptions.length > 1 && (
                        <span className="ml-1.5 shrink-0 rounded-full bg-fill px-1.5 text-xs font-semibold text-fg-muted">
                            +{selectedOptions.length - 1}
                        </span>
                    )}
                    <ChevronDown
                        className={`pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                    />
                </div>

                {isOpen &&
                    panelPosition &&
                    typeof document !== "undefined" &&
                    createPortal(
                        <div
                            ref={panelRef}
                            style={{
                                position: "fixed",
                                top: panelPosition.top,
                                left: panelPosition.left,
                                width: panelPosition.width,
                                maxHeight: panelPosition.maxHeight,
                            }}
                            className="motion-safe:animate-pop-in z-[100] flex flex-col overflow-hidden rounded-xl border border-line bg-card shadow-lg"
                        >
                            <div className="shrink-0 border-b border-line-soft p-2">
                                <input
                                    ref={inputRef}
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key !== "Escape") return;
                                        // Dialogs close on a window-level Escape; this one should only close the panel.
                                        e.stopPropagation();
                                        close();
                                    }}
                                    placeholder={t("searchEllipsis")}
                                    className="h-8 w-full rounded-lg border border-line bg-sunken px-3 text-sm text-fg outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                                />
                            </div>

                            {values.length > 0 && (
                                <button
                                    type="button"
                                    onMouseDown={() => onChange([])}
                                    className="flex w-full shrink-0 items-center gap-2 border-b border-line-soft px-3 py-2 text-left text-xs text-fg-subtle transition-colors hover:bg-sunken"
                                >
                                    <X size={11} /> {t("clearAllSelection")}
                                </button>
                            )}

                            <ul id={listboxId} role="listbox" aria-multiselectable="true" className="flex-1 overflow-y-auto [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin] dark:[scrollbar-color:var(--fg-faint)_transparent]">
                                {filtered.length === 0 ? (
                                    <li className="px-3 py-4 text-center text-sm text-fg-subtle">{t("noResults")}</li>
                                ) : (
                                    listed.slice(0, maxVisible).map((opt, index) => {
                                        const isSelected = values.includes(opt.value);
                                        const startsRest = index === pinnedShown && pinnedShown > 0;
                                        return (
                                            <li
                                                key={opt.value}
                                                role="option"
                                                aria-selected={isSelected}
                                                onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    toggle(opt.value);
                                                }}
                                                className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-fg transition-colors hover:bg-fill ${
                                                    startsRest ? "border-t border-line" : ""
                                                }`}
                                            >
                                                <span
                                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                                        isSelected ? "border-brand bg-[#e3000f] text-white" : "border-[#cbd5e1] bg-card dark:border-fg-faint"
                                                    }`}
                                                >
                                                    {isSelected && <Check size={12} />}
                                                </span>
                                                {opt.label}
                                            </li>
                                        );
                                    })
                                )}
                            </ul>

                            {(normalizedQuery !== "" || (maxVisible !== undefined && filtered.length > maxVisible)) && (
                                <div className="shrink-0 border-t border-line-soft px-3 py-1.5 text-right text-xs text-fg-subtle">
                                    {maxVisible !== undefined && filtered.length > maxVisible
                                        ? t("shownOfTotal", { shown: maxVisible, total: filtered.length })
                                        : t("resultCount", { count: filtered.length })}
                                </div>
                            )}
                        </div>,
                        document.body
                    )}
            </div>

            {!compact && selectedOptions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                    {selectedOptions.map((opt) => (
                        <span
                            key={opt.value}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-sunken px-3 py-1 text-xs font-medium text-fg"
                        >
                            {opt.label}
                            <button
                                type="button"
                                onClick={() => toggle(opt.value)}
                                disabled={disabled}
                                className="cursor-pointer text-fg-muted transition hover:text-brand disabled:cursor-not-allowed"
                                aria-label={t("removeItem", { label: opt.label })}
                            >
                                <X size={12} />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
