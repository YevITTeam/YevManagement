"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

interface PaginationProps {
    pageIndex: number;
    totalPages: number;
    onPageChange: (pageIndex: number) => void;
    disabled?: boolean;
    /** Left-hand count text, e.g. "1-10 of 42". Hidden below `sm` in favour of `compactSummary`. */
    summary: ReactNode;
    /** Short count shown below `sm` (defaults to nothing). */
    compactSummary?: ReactNode;
    /** With `onPageSizeChange`, shows a "rows" box; a new size jumps back to page 1. */
    pageSize?: number;
    onPageSizeChange?: (pageSize: number) => void;
}

// Matches GenericRepository.MaxPageSize on the BE.
const MAX_PAGE_SIZE = 1000;
const PAGE_SIZE_PRESETS = [20, 50, 100];

// Page window of at most 7 slots ("…" included) so the pager keeps a fixed width.
function buildPageItems(current: number, total: number): (number | "…")[] {
    if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
    if (current <= 4) return [1, 2, 3, 4, 5, "…", total];
    if (current >= total - 3) return [1, "…", total - 4, total - 3, total - 2, total - 1, total];
    return [1, "…", current - 1, current, current + 1, "…", total];
}

const arrowClassName =
    "inline-flex size-9 cursor-pointer items-center justify-center rounded-lg text-fg-muted transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

// Footer of a paged list: count on the left, `‹ 1 2 3 … ›` on the right. The page buttons collapse to
// `‹ 2 / 9 ›` below `sm`, and the nav is omitted when there is a single page.
export function Pagination({ pageIndex, totalPages, onPageChange, disabled, summary, compactSummary, pageSize, onPageSizeChange }: PaginationProps) {
    const tCommon = useTranslations("Common");
    const pageSizeId = useId();
    const [presetsOpen, setPresetsOpen] = useState(false);
    const pageSizeRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!presetsOpen) return;
        const close = (event: MouseEvent | KeyboardEvent) => {
            if (event instanceof KeyboardEvent ? event.key === "Escape" : !pageSizeRef.current?.contains(event.target as Node)) setPresetsOpen(false);
        };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", close);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", close);
        };
    }, [presetsOpen]);

    const applyPageSize = (next: number) => {
        setPresetsOpen(false);
        if (next === pageSize) return;
        onPageChange(1);
        onPageSizeChange?.(next);
    };

    // Applied on Enter/blur, not per keystroke, so typing "100" doesn't fetch for "1" and "10" first.
    const commitPageSize = (input: HTMLInputElement) => {
        const next = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(Number(input.value))));
        if (input.value.trim() === "" || !Number.isFinite(next) || next === pageSize) {
            input.value = String(pageSize);
            return;
        }
        applyPageSize(next);
    };

    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-4 py-2.5">
            <p className="text-sm tabular-nums text-fg-muted">
                <span className="hidden sm:inline">{summary}</span>
                <span className="sm:hidden">{compactSummary}</span>
            </p>
            <div className="flex items-center gap-3">
                {onPageSizeChange && pageSize !== undefined && (
                    <div className="flex items-center gap-2 whitespace-nowrap text-sm text-fg-muted" title={tCommon("rowsPerPageTitle")}>
                        <label htmlFor={pageSizeId}>{tCommon("rowsPerPage")}</label>
                        {/* Typed sizes stay possible; the presets just save typing the common ones. */}
                        <div ref={pageSizeRef} className="relative">
                            <input
                                id={pageSizeId}
                                key={pageSize}
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={MAX_PAGE_SIZE}
                                defaultValue={pageSize}
                                onBlur={(event) => commitPageSize(event.currentTarget)}
                                onKeyDown={(event) => event.key === "Enter" && commitPageSize(event.currentTarget)}
                                className="h-9 w-20 rounded-md border border-line bg-card pl-2 pr-7 text-right text-sm tabular-nums text-fg outline-none [appearance:textfield] focus:border-brand focus:ring-2 focus:ring-brand-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                            <button
                                type="button"
                                onClick={() => setPresetsOpen((open) => !open)}
                                aria-label={tCommon("rowsPerPage")}
                                aria-expanded={presetsOpen}
                                className="absolute inset-y-0 right-0 flex w-7 cursor-pointer items-center justify-center rounded-r-md text-fg-subtle transition hover:text-fg"
                            >
                                <ChevronDown className={`size-3.5 transition-transform duration-150 ${presetsOpen ? "rotate-180" : ""}`} />
                            </button>
                            {presetsOpen && (
                                <ul role="listbox" className="absolute bottom-full right-0 z-30 mb-1 w-20 overflow-hidden rounded-lg border border-line bg-card py-1 shadow-lg motion-safe:animate-pop-in">
                                    {PAGE_SIZE_PRESETS.map((size) => (
                                        <li key={size} role="option" aria-selected={size === pageSize}>
                                            <button
                                                type="button"
                                                onClick={() => applyPageSize(size)}
                                                className={`flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-sm tabular-nums transition hover:bg-fill ${
                                                    size === pageSize ? "font-semibold text-brand" : "text-fg"
                                                }`}
                                            >
                                                {size}
                                                {size === pageSize && <Check className="size-3.5" />}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
                {totalPages > 1 && (
                    <nav
                        aria-label={tCommon("pageOf", {
                            current: pageIndex,
                            total: totalPages,
                        })}
                        className="flex items-center gap-1"
                    >
                        <button
                            type="button"
                            disabled={pageIndex <= 1 || disabled}
                            onClick={() => onPageChange(Math.max(1, pageIndex - 1))}
                            aria-label={tCommon("prevPage")}
                            className={arrowClassName}
                        >
                            <ChevronLeft className="size-4" />
                        </button>
                        <span className="inline-flex h-9 items-center px-2 text-sm font-medium tabular-nums text-fg sm:hidden">
                            {pageIndex} / {totalPages}
                        </span>
                        <span className="hidden items-center gap-1 sm:flex">
                            {buildPageItems(pageIndex, totalPages).map((item, index) =>
                                item === "…" ? (
                                    <span key={`gap-${index}`} className="inline-flex h-9 min-w-9 items-center justify-center text-sm text-fg-soft">
                                        …
                                    </span>
                                ) : (
                                    <button
                                        key={item}
                                        type="button"
                                        disabled={disabled}
                                        aria-current={item === pageIndex ? "page" : undefined}
                                        onClick={() => onPageChange(item)}
                                        className={`inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-medium tabular-nums ${
                                            item === pageIndex ? "bg-fill-deep text-fg" : "text-fg/70 hover:bg-fill hover:text-fg"
                                        }`}
                                    >
                                        {item}
                                    </button>
                                )
                            )}
                        </span>
                        <button
                            type="button"
                            disabled={pageIndex >= totalPages || disabled}
                            onClick={() => onPageChange(pageIndex + 1)}
                            aria-label={tCommon("nextPage")}
                            className={arrowClassName}
                        >
                            <ChevronRight className="size-4" />
                        </button>
                    </nav>
                )}
            </div>
        </div>
    );
}
