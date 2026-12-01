"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface SecondaryPasswordDialogProps {
    isOpen: boolean;
    title: string;
    label: string;
    hint: ReactNode;
    // true = show the hint as a warning (user has no secondary password yet).
    hintIsWarning?: boolean;
    value: string;
    onChange: (value: string) => void;
    confirmLabel: string;
    cancelLabel: string;
    closeLabel: string;
    loading?: boolean;
    onConfirm: () => void;
    onClose: () => void;
}

export default function SecondaryPasswordDialog({
    isOpen,
    title,
    label,
    hint,
    hintIsWarning = false,
    value,
    onChange,
    confirmLabel,
    cancelLabel,
    closeLabel,
    loading = false,
    onConfirm,
    onClose,
}: SecondaryPasswordDialogProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) inputRef.current?.focus();
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto py-8 motion-safe:dialog-in"
            onKeyDown={(event) => {
                if (event.key === "Escape" && !loading) onClose();
            }}
        >
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />
            <div role="dialog" aria-modal="true" className="z-60 mx-4 w-full max-w-sm rounded-xl border border-line bg-card p-5 shadow-xl">
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-base font-semibold text-fg">{title}</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="cursor-pointer text-fg-muted transition hover:text-fg disabled:opacity-50"
                        aria-label={closeLabel}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!loading) onConfirm();
                    }}
                    className="space-y-3"
                >
                    <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted">
                            {label} <span className="text-danger">*</span>
                        </span>
                        <input
                            ref={inputRef}
                            type="password"
                            value={value}
                            onChange={(event) => onChange(event.target.value)}
                            disabled={loading}
                            autoComplete="off"
                            className="h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken"
                        />
                    </label>
                    {hint && (
                        <p
                            className={`rounded-lg border px-3 py-2 text-xs ${
                                hintIsWarning ? "border-brand-line bg-brand-tint text-danger" : "border-line bg-sunken text-fg-muted"
                            }`}
                        >
                            {hint}
                        </p>
                    )}
                    <div className="flex justify-end gap-3 pt-1">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {cancelLabel}
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {confirmLabel}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
