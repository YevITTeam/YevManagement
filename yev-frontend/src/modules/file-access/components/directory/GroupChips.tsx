"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/navigation";

export interface ChipGroup {
    group: string;
    description: string | null;
    /** Nested path when membership comes through other groups. */
    via?: string[];
}

// Each chip opens that group's page; description and nesting path live in the hover text.
export default function GroupChips({ label, groups }: { label: string; groups: ChipGroup[] }) {
    const t = useTranslations("FileAccessDirectory");
    if (groups.length === 0) return null;
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">
                {label} ({groups.length})
            </span>
            {groups.map((g) => {
                const nested = g.via && g.via.length > 0;
                const title = [g.description, nested ? t("nestedVia", { path: g.via!.join(" › ") }) : null].filter(Boolean).join("\n");
                return (
                    <Link
                        key={g.group}
                        href={{ pathname: "/file-access/groups", query: { sam: g.group } }}
                        title={title || undefined}
                        className={`rounded-full border px-2.5 py-0.5 text-xs transition hover:border-brand hover:text-brand ${
                            nested ? "border-dashed border-line text-fg-muted" : "border-line bg-sunken text-fg"
                        }`}
                    >
                        {g.group}
                    </Link>
                );
            })}
        </div>
    );
}
