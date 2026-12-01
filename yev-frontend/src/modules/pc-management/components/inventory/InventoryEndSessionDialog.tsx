"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "react-toastify";
import { X } from "lucide-react";

import { InventoryApi } from "@/modules/pc-management/api/inventory.api";
import type { InventorySessionDto } from "@/modules/pc-management/types/inventory.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { getApiErrorMessage } from "@/lib/apiError";

interface InventoryEndSessionDialogProps {
    isOpen: boolean;
    session: InventorySessionDto | null;
    onClose: () => void;
    onEnded: (session: InventorySessionDto) => void;
}

// Remaining Pending devices become Missing with a free-text note (no checklist, same as server check); locked once sent.
export default function InventoryEndSessionDialog({ isOpen, session, onClose, onEnded }: InventoryEndSessionDialogProps) {
    const t = useTranslations("Asset.Inventory");
    const tCommon = useTranslations("Common");

    const [itemNotes, setItemNotes] = useState<Record<number, string>>({});
    const [submitting, setSubmitting] = useState(false);

    useDialogReset(isOpen, session, () => {
        setItemNotes({});
    });

    if (!isOpen || !session) return null;

    const pendingItems = session.items.filter((item) => item.status === 0);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setSubmitting(true);
        try {
            const result = await InventoryApi.end(session.id, {
                items: pendingItems.map((item) => ({ inventorySessionItemId: item.id, note: itemNotes[item.id]?.trim() || undefined })),
            });
            onEnded(result);
        } catch (err) {
            console.error(err);
            toast.error(getApiErrorMessage(err, t("endError")));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !submitting && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                className="z-60 mx-4 flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-line bg-card shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-line px-6 py-4">
                    <h3 className="text-lg font-semibold text-fg">{t("endDialogTitle")}</h3>
                    <button
                        type="button"
                        onClick={() => !submitting && onClose()}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
                    <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
                        {pendingItems.length === 0 ? (
                            <p className="text-sm text-ok">{t("allFoundHint")}</p>
                        ) : (
                            <div>
                                <h4 className="mb-2 text-sm font-semibold text-danger">
                                    {t("pendingItemsTitle", { count: pendingItems.length })}
                                </h4>
                                <div className="space-y-3">
                                    {pendingItems.map((item) => (
                                        <div key={item.id} className="rounded-lg border border-brand-line bg-brand-tint p-3">
                                            <div className="text-sm font-semibold text-fg">
                                                {item.deviceCode} - {item.deviceName}
                                            </div>
                                            <input
                                                value={itemNotes[item.id] ?? ""}
                                                onChange={(event) => setItemNotes((current) => ({ ...current, [item.id]: event.target.value }))}
                                                placeholder={t("missingNotePlaceholder")}
                                                className="mt-2 h-9 w-full rounded-md border border-line bg-card px-3 text-sm text-fg outline-none focus:border-brand focus:ring-2 focus:ring-brand-ring"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-3 border-t border-line px-6 py-4">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {tCommon("cancel")}
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {submitting ? t("ending") : t("endConfirmSubmit")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
