"use client";

import { useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";

// The AD password is asked again before every change and sent once; it is never stored.
export default function PasswordField({ value, onChange, onEnter, id = "fa-password" }: {
    value: string;
    onChange: (value: string) => void;
    onEnter?: () => void;
    id?: string;
}) {
    const t = useTranslations("FileAccessCommon");
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted" title={t("passwordHint")}>
                {t("password")}
            </label>
            <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                <input
                    id={id}
                    type="password"
                    autoComplete="current-password"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
                    className="h-10 w-full rounded-lg border border-line bg-card pl-9 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                />
            </div>
        </div>
    );
}
