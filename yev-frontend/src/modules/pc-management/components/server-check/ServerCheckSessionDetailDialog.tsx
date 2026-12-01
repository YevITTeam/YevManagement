"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { CheckCircle2, Circle, Loader2, X, XCircle } from "lucide-react";

import { ServerCheckApi } from "@/modules/pc-management/api/server-check.api";
import type { ServerCheckSessionDto } from "@/modules/pc-management/types/server-check.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";

interface ServerCheckSessionDetailDialogProps {
    sessionId: number | null;
    onClose: () => void;
}

function ItemStatusIcon({ status }: { status: number }) {
    if (status === 1) return <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />;
    if (status === 2) return <XCircle className="h-4 w-4 shrink-0 text-danger" />;
    return <Circle className="h-4 w-4 shrink-0 text-fg-subtle" />;
}

export default function ServerCheckSessionDetailDialog({ sessionId, onClose }: ServerCheckSessionDetailDialogProps) {
    const t = useTranslations("Asset.ServerCheck");
    const tCommon = useTranslations("Common");
    const [session, setSession] = useState<ServerCheckSessionDto | null>(null);

    const { isLoading } = useFetchEffect(
        () => {
            if (sessionId === null) return Promise.resolve(null);
            return ServerCheckApi.getById(sessionId);
        },
        [sessionId],
        (data) => setSession(data),
        t("loadDetailError"),
        (message) => toast.error(message)
    );

    if (sessionId === null) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center print:hidden motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={onClose} />

            <div role="dialog" aria-modal="true" className="z-60 mx-4 flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl border border-line bg-card shadow-xl">
                <div className="flex items-center justify-between border-b border-line px-6 py-4">
                    <h3 className="text-lg font-semibold text-fg">{t("detailDialogTitle")}</h3>
                    <button type="button" onClick={onClose} className="cursor-pointer text-fg-muted transition hover:text-fg" aria-label={tCommon("close")}>
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-4">
                    {isLoading || !session ? (
                        <div className="flex justify-center py-8">
                            <Loader2 className="h-5 w-5 animate-spin text-fg-muted" />
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div>
                                <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">{t("itemsSectionTitle")}</h4>
                                <ul className="divide-y divide-line-soft rounded-lg border border-line">
                                    {session.items.map((item) => (
                                        <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-medium text-fg">
                                                    {item.deviceCode} - {item.deviceName}
                                                </div>
                                                <div className="text-xs text-fg-subtle">
                                                    {item.categoryText}
                                                    {item.note && ` — ${item.note}`}
                                                </div>
                                            </div>
                                            <ItemStatusIcon status={item.status} />
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div>
                                <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">{t("manualItemsTitle")}</h4>
                                <ul className="divide-y divide-line-soft rounded-lg border border-line">
                                    {session.manualResults.map((m) => (
                                        <li key={m.manualItemId} className="flex items-center justify-between gap-3 px-3 py-2">
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-medium text-fg">{m.manualItemName}</div>
                                                {m.note && <div className="text-xs text-fg-subtle">{m.note}</div>}
                                            </div>
                                            <ItemStatusIcon status={m.status} />
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
