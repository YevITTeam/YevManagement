import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import InfoTooltip from "@/components/ui/InfoTooltip";

// Settings block in the AttendanceSettingPanel style: icon + title header, label-left/control-right rows.
export function ScanPanel({ icon: Icon, title, hint, actions, children }: { icon: LucideIcon; title: string; hint?: string; actions?: ReactNode; children: ReactNode }) {
    return (
        <section className="rounded-xl border border-line bg-card shadow-sm">
            <header className="flex min-h-11 items-center gap-2 border-b border-line px-4 py-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-tint text-brand">
                    <Icon className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-semibold text-fg">{title}</h2>
                {hint && <InfoTooltip text={hint} />}
                {actions && <div className="ml-auto flex items-center gap-1.5">{actions}</div>}
            </header>
            <div className="divide-y divide-line-soft">{children}</div>
        </section>
    );
}

export function ScanRow({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2">
            <span
                title={hint}
                className={`text-sm text-fg ${hint ? "cursor-help decoration-[#c4c9cd] decoration-dotted underline-offset-4 hover:underline dark:decoration-fg-faint" : ""}`}
            >
                {label}
            </span>
            <div className="flex flex-wrap items-center justify-end gap-1.5">{children}</div>
        </div>
    );
}

export const primaryButtonClassName =
    "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-[#e3000f] px-3 text-xs font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50";
