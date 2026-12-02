"use client";

import { Copy, TriangleAlert, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";

import type { AgentKeyDto } from "@/modules/file-access/types/file-access.dto";

// The BE never returns the key again, so the parent drops it as soon as this closes.
export default function AgentKeyDialog({ agentKey, onClose }: { agentKey: AgentKeyDto | null; onClose: () => void }) {
    const t = useTranslations("FileAccessServers");
    const tCommon = useTranslations("Common");
    if (!agentKey) return null;

    const copy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(t("copied"));
        } catch (err) {
            console.error(err);
            toast.error(t("copyError"));
        }
    };

    const block = (label: string, value: string) => (
        <div>
            <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-medium text-fg-muted">{label}</span>
                <button
                    type="button"
                    onClick={() => copy(value)}
                    title={t("copy")}
                    aria-label={t("copy")}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-fg-muted transition hover:bg-fill hover:text-fg"
                >
                    <Copy className="h-3.5 w-3.5" />
                </button>
            </div>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-sunken px-3 py-2 font-mono text-xs text-fg">{value}</pre>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={onClose} />
            <div role="dialog" aria-modal="true" aria-labelledby="agent-key-title" className="z-60 mx-4 w-full max-w-xl rounded-xl border border-line bg-card p-6 shadow-xl">
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="agent-key-title" className="text-lg font-semibold text-fg">{t("keyTitle")}</h3>
                    <button type="button" onClick={onClose} aria-label={tCommon("close")} className="cursor-pointer text-fg-muted transition hover:text-fg">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <div className="space-y-4">
                    {block(t("key"), agentKey.key)}
                    {block(t("installCommand"), agentKey.installCommand)}
                    <p className="flex items-center gap-1.5 text-xs text-warn">
                        <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
                        {t("keyOnce")}
                    </p>
                </div>
                <div className="mt-6 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill"
                    >
                        {tCommon("close")}
                    </button>
                </div>
            </div>
        </div>
    );
}
