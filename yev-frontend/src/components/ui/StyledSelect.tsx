"use client";

import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

const triggerBaseClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 pr-9 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken disabled:opacity-60";

const MARGIN = 8;
const MIN_PANEL_HEIGHT = 160;
const MAX_PANEL_HEIGHT = 256;

// Custom dropdown for short fixed enums: native <option> can't be styled, and a search box would only add clicks.
export interface StyledSelectOption<T extends string | number> {
    value: T;
    label: string;
    /** Tailwind bg class for the status dot (e.g. "bg-[#16a34a]"); omit for no dot. */
    dotClassName?: string;
    disabled?: boolean;
    /** Heading shown above the first option of each group (like <optgroup>); keep a group's options adjacent. */
    group?: string;
}

interface StyledSelectProps<T extends string | number> {
    options: StyledSelectOption<T>[];
    value: T;
    onChange: (value: T) => void;
    disabled?: boolean;
    triggerClassName?: string;
    ariaLabel?: string;
    /** Trigger text while the "" option is selected (e.g. the field name in a label-less filter); the list keeps the option's own label. */
    emptyLabel?: string;
    /** Trigger id, for an external `<label htmlFor>`. */
    id?: string;
}

interface PanelPosition {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
    minWidth: number;
    maxHeight: number;
    /** Trigger sits in a `.light` paper area; the portaled panel must stay light too. */
    light: boolean;
}

export function StyledSelect<T extends string | number>({
    options,
    value,
    onChange,
    disabled,
    triggerClassName,
    ariaLabel,
    emptyLabel,
    id,
}: StyledSelectProps<T>) {
    const [position, setPosition] = useState<PanelPosition | null>(null);
    const [activeIndex, setActiveIndex] = useState(-1);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLUListElement>(null);
    const listboxId = useId();
    const isOpen = position !== null;

    // Panel is portaled with position: fixed from coordinates taken at open, so dialogs and scroll boxes can't clip it; scroll/resize closes it.
    useEffect(() => {
        if (!isOpen) return;
        function handleOutside(e: MouseEvent) {
            const target = e.target as Node;
            if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
            setPosition(null);
        }
        // Capture phase also sees scrolls inside the panel's own list; ignore those or it closes instantly.
        function handleScroll(e: Event) {
            if (panelRef.current?.contains(e.target as Node)) return;
            setPosition(null);
        }
        function handleResize() {
            setPosition(null);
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

    useEffect(() => {
        if (activeIndex < 0) return;
        panelRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
    }, [activeIndex]);

    const selectedIndex = options.findIndex((option) => option.value === value);
    const selected = options[selectedIndex];
    const hasDots = options.some((option) => option.dotClassName);

    function open() {
        const trigger = triggerRef.current;
        if (disabled || !trigger) return;
        const rect = trigger.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom - MARGIN;
        const spaceAbove = rect.top - MARGIN;
        const openUp = spaceBelow < MIN_PANEL_HEIGHT && spaceAbove > spaceBelow;
        // Anchoring to the trigger's far edge keeps a content-wide panel on screen without measuring it first.
        const anchorRight = rect.left > window.innerWidth / 2;
        setPosition({
            top: openUp ? undefined : rect.bottom + 4,
            bottom: openUp ? window.innerHeight - rect.top + 4 : undefined,
            left: anchorRight ? undefined : rect.left,
            right: anchorRight ? window.innerWidth - rect.right : undefined,
            minWidth: rect.width,
            maxHeight: Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, openUp ? spaceAbove : spaceBelow)),
            light: trigger.closest(".light") !== null,
        });
        setActiveIndex(selectedIndex);
    }

    function close() {
        setPosition(null);
    }

    function choose(index: number) {
        const option = options[index];
        if (option?.disabled) return;
        if (option) onChange(option.value);
        close();
    }

    // Next enabled option in the given direction, or `from` when there is none.
    function step(from: number, direction: 1 | -1) {
        for (let index = from + direction; index >= 0 && index < options.length; index += direction) {
            if (!options[index].disabled) return index;
        }
        return from;
    }

    function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
        if (!isOpen) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                open();
            }
            return;
        }
        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                setActiveIndex((index) => step(index, 1));
                break;
            case "ArrowUp":
                e.preventDefault();
                setActiveIndex((index) => step(index, -1));
                break;
            case "Home":
                e.preventDefault();
                setActiveIndex(step(-1, 1));
                break;
            case "End":
                e.preventDefault();
                setActiveIndex(step(options.length, -1));
                break;
            case "Enter":
                e.preventDefault();
                choose(activeIndex);
                break;
            case "Escape":
                // Stop here so a surrounding dialog/popover's Escape handler doesn't close it too; React's root is `document`,
                // so listeners on `document` itself need stopImmediatePropagation.
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopImmediatePropagation();
                close();
                break;
            case "Tab":
                close();
                break;
        }
    }

    return (
        <div className="relative">
            <button
                ref={triggerRef}
                id={id}
                type="button"
                disabled={disabled}
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-controls={isOpen ? listboxId : undefined}
                aria-activedescendant={isOpen && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
                onClick={() => (isOpen ? close() : open())}
                onKeyDown={handleKeyDown}
                className={`${triggerClassName ?? triggerBaseClassName} flex cursor-pointer items-center text-left ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
                {selected?.dotClassName && <span className={`mr-2 h-2 w-2 shrink-0 rounded-full ${selected.dotClassName}`} />}
                <span className="flex-1 truncate">{value === "" && emptyLabel ? emptyLabel : (selected?.label ?? "")}</span>
                <ChevronDown
                    className={`pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                />
            </button>

            {position &&
                createPortal(
                    <ul
                        ref={panelRef}
                        id={listboxId}
                        role="listbox"
                        style={{ position: "fixed", top: position.top, bottom: position.bottom, left: position.left, right: position.right, minWidth: position.minWidth, maxHeight: position.maxHeight }}
                        className={`${position.light ? "light " : ""}motion-safe:animate-pop-in z-[100] w-max max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-line bg-card py-1 shadow-lg`}
                    >
                        {options.map((option, index) => (
                            <Fragment key={`${option.group ?? ""}:${option.value}`}>
                                {option.group && option.group !== options[index - 1]?.group && (
                                    <li role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-fg-subtle">
                                        {option.group}
                                    </li>
                                )}
                                <li
                                    id={`${listboxId}-${index}`}
                                    data-index={index}
                                    role="option"
                                    aria-selected={option.value === value}
                                    aria-disabled={option.disabled || undefined}
                                    // preventDefault keeps focus on the trigger so the keyboard keeps working.
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        choose(index);
                                    }}
                                    onMouseEnter={() => !option.disabled && setActiveIndex(index)}
                                    className={`flex items-center whitespace-nowrap px-3 py-2 text-sm transition-colors ${
                                        option.disabled
                                            ? "cursor-not-allowed text-fg-faint"
                                            : `cursor-pointer ${index === activeIndex ? "bg-brand-tint text-brand" : "text-fg"}`
                                    } ${option.value === value ? "font-semibold text-brand" : ""}`}
                                >
                                    {hasDots && <span className={`mr-2 h-2 w-2 shrink-0 rounded-full ${option.dotClassName ?? "bg-transparent"}`} />}
                                    {option.label}
                                </li>
                            </Fragment>
                        ))}
                    </ul>,
                    document.body
                )}
        </div>
    );
}
