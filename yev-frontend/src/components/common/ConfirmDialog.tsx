"use client";

import { useEffect } from "react";

interface ConfirmDialogProps {
    isOpen: boolean;
    title?: string;
    message?: React.ReactNode;
    onApprove: () => void | Promise<void>;
    onDenied?: () => void | Promise<void>;
    approveLabel?: string;
    deniedLabel?: string;
    loading?: boolean;
}

export default function ConfirmDialog({
    isOpen,
    title = "Xác nhận",
    message = "Bạn có chắc muốn thực hiện hành động này?",
    onApprove,
    onDenied,
    approveLabel = "Xác nhận",
    deniedLabel = "Huỷ",
    loading = false,
}: ConfirmDialogProps) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (!isOpen) return;
            if (e.key === "Escape") {
                e.preventDefault();
                onDenied?.();
            }
            if (e.key === "Enter") {
                e.preventDefault();
                if (!loading) onApprove();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, loading, onApprove, onDenied]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40 dark:bg-black/60" onClick={() => onDenied?.()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirm-title"
                className="z-60 mx-4 w-full max-w-md rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <h3 id="confirm-title" className="mb-2 text-lg font-semibold text-fg">
                    {title}
                </h3>

                <div className="mb-5 text-sm text-fg-muted">{message}</div>

                <div className="flex justify-end gap-3">
                    <button
                        onClick={() => onDenied?.()}
                        className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={loading}
                    >
                        {deniedLabel}
                    </button>

                    <button
                        onClick={() => onApprove()}
                        className="cursor-pointer rounded-lg bg-[#930006] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#7a0005] disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={loading}
                    >
                        {loading ? "Đang..." : approveLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
