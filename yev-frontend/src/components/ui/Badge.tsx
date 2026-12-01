import type { ReactNode } from "react";

// Status pill (DESIGN_SYSTEM.md §4.6). Colors are exactly the ones already hand-rolled per-screen
// in the Workflow module (FormDefinitionList.isPublished, WorkflowRequestList.STATUS_META) —
// centralized here instead of re-declaring the same bg/text pair in every file.
export type BadgeVariant = "neutral" | "info" | "success" | "warning" | "danger";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
    neutral: "bg-fill text-fg-muted",
    info: "bg-[#e8f0fe] text-[#1a56db] dark:bg-[#1a2a44] dark:text-[#8ab4f8]",
    success: "bg-ok-tint text-[#1e7a34] dark:text-ok",
    warning: "bg-[#fff8ee] text-[#8a5a00] dark:bg-warn-tint dark:text-warn",
    danger: "bg-[#fde8e8] text-danger dark:bg-brand-tint",
};

interface BadgeProps {
    variant: BadgeVariant;
    withDot?: boolean;
    children: ReactNode;
}

export function Badge({ variant, withDot, children }: BadgeProps) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${VARIANT_CLASSES[variant]}`}
        >
            {withDot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
            {children}
        </span>
    );
}
