"use client";

import { useEffect, type ReactNode } from "react";

interface FormDialogProps {
    isOpen: boolean;
    title: string;
    onClose: () => void;
    onSubmit: () => void;
    loading?: boolean;
    submitLabel: string;
    cancelLabel: string;
    maxWidthClassName?: string;
    /** Dark-red submit for destructive actions (delete, reject, remove). */
    danger?: boolean;
    children: ReactNode;
}

// Small "select a few fields, then confirm" dialog — same chrome as ConfirmDialog.tsx but with a
// custom body instead of a plain message. Extracted from 2 near-identical hand-rolled modals in
// WorkflowRequestDetail.tsx (send-back / add-approver) so the module doesn't keep 1 modal shell
// per feature.
export default function FormDialog({
    isOpen,
    title,
    onClose,
    onSubmit,
    loading,
    submitLabel,
    cancelLabel,
    maxWidthClassName = "max-w-sm",
    danger,
    children,
}: FormDialogProps) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (!isOpen || loading) return;
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, loading, onClose]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="form-dialog-title"
                className={`z-60 mx-4 w-full ${maxWidthClassName} rounded-xl border border-line bg-card p-6 shadow-xl`}
            >
                <h3 id="form-dialog-title" className="mb-4 text-lg font-semibold text-fg">
                    {title}
                </h3>

                <div className="space-y-4">{children}</div>

                <div className="mt-6 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={() => !loading && onClose()}
                        disabled={loading}
                        className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onSubmit}
                        disabled={loading}
                        className={`cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            danger ? "bg-[#930006] hover:bg-[#6f0004]" : "bg-[#e3000f] hover:bg-[#b40009]"
                        }`}
                    >
                        {submitLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
