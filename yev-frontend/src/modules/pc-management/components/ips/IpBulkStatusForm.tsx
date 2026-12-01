"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { ipStatusDotClasses, ipStatusLabels } from "./ip-status";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { StyledSelect } from "@/components/ui/StyledSelect";

// Status accepts only 0/1; updateNote=false keeps each IP's own note.
export interface IpBulkStatusFormValues {
    status: "0" | "1";
    updateNote: boolean;
    note: string;
}

interface IpBulkStatusFormProps {
    isOpen: boolean;
    selectedCount: number;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: IpBulkStatusFormValues) => void | Promise<void>;
}

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

const emptyValues: IpBulkStatusFormValues = { status: "0", updateNote: false, note: "" };

export default function IpBulkStatusForm({ isOpen, selectedCount, loading = false, onClose, onSubmit }: IpBulkStatusFormProps) {
    const [values, setValues] = useState<IpBulkStatusFormValues>(emptyValues);

    useDialogReset(isOpen, isOpen, () => {
        setValues(emptyValues);
    });

    if (!isOpen) return null;

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        onSubmit(values);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="ip-bulk-status-form-title"
                className="z-60 mx-4 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="ip-bulk-status-form-title" className="text-lg font-semibold text-fg">
                        Đổi trạng thái hàng loạt
                    </h3>
                    <button
                        type="button"
                        onClick={() => !loading && onClose()}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label="Đóng"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <p className="rounded-lg border border-[#d8e2ff] dark:border-line bg-[#f4f5ff] dark:bg-fill px-3 py-2 text-sm text-[#004494] dark:text-blue-300">
                        Đang áp dụng cho <strong>{selectedCount}</strong> địa chỉ IP đã chọn. IP đang gắn thiết bị sẽ tự động bị bỏ qua.
                    </p>

                    <label className="block">
                        <span className={fieldLabelClassName}>Trạng thái mới</span>
                        <StyledSelect
                            value={values.status}
                            onChange={(status) => setValues((current) => ({ ...current, status }))}
                            disabled={loading}
                            triggerClassName={`${fieldClassName} pr-9`}
                            options={[
                                { value: "0" as const, label: ipStatusLabels[0], dotClassName: ipStatusDotClasses[0] },
                                { value: "1" as const, label: ipStatusLabels[1], dotClassName: ipStatusDotClasses[1] },
                            ]}
                        />
                    </label>

                    <label className="flex items-center gap-2 text-sm text-fg">
                        <input
                            type="checkbox"
                            checked={values.updateNote}
                            onChange={(event) => setValues((current) => ({ ...current, updateNote: event.target.checked }))}
                            disabled={loading}
                            className="h-4 w-4 rounded border-line"
                        />
                        Đồng thời ghi đè Ghi chú cho toàn bộ IP cập nhật được
                    </label>

                    {values.updateNote && (
                        <label className="block">
                            <span className={fieldLabelClassName}>Ghi chú mới</span>
                            <textarea
                                value={values.note}
                                onChange={(event) => setValues((current) => ({ ...current, note: event.target.value }))}
                                placeholder="Để trống để xoá ghi chú hiện có..."
                                disabled={loading}
                                rows={3}
                                className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken"
                            />
                        </label>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Huỷ
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading ? "Đang cập nhật..." : "Áp dụng"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
