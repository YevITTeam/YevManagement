"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { SoftwareGroupDto } from "@/modules/pc-management/types/software-group.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { RequiredMark } from "@/components/ui/RequiredMark";

export interface SoftwareGroupFormValues {
    groupCode: string;
    groupName: string;
}

interface SoftwareGroupFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: SoftwareGroupDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: SoftwareGroupFormValues) => void | Promise<void>;
}

const emptyValues: SoftwareGroupFormValues = { groupCode: "", groupName: "" };

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

export default function SoftwareGroupForm({ isOpen, mode, initial, loading = false, onClose, onSubmit }: SoftwareGroupFormProps) {
    const [values, setValues] = useState<SoftwareGroupFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(current ? { groupCode: current.groupCode, groupName: current.groupName } : emptyValues);
    });

    if (!isOpen) return null;

    const handleChange = (field: keyof SoftwareGroupFormValues, value: string) => {
        setValues((current) => ({ ...current, [field]: value }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.groupCode.trim() || !values.groupName.trim()) return;
        onSubmit(values);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="software-group-form-title"
                className="z-60 mx-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="software-group-form-title" className="text-lg font-semibold text-fg">
                        {mode === "create" ? "Thêm nhóm phần mềm" : "Cập nhật nhóm phần mềm"}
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
                    <label className="block">
                        <span className={fieldLabelClassName}>Mã nhóm phần mềm<RequiredMark /></span>
                        <input
                            value={values.groupCode}
                            onChange={(event) => handleChange("groupCode", event.target.value)}
                            placeholder="Nhập mã nhóm phần mềm..."
                            disabled={loading}
                            autoFocus
                            required
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>Tên nhóm phần mềm<RequiredMark /></span>
                        <input
                            value={values.groupName}
                            onChange={(event) => handleChange("groupName", event.target.value)}
                            placeholder="Nhập tên nhóm phần mềm..."
                            disabled={loading}
                            required
                            className={fieldClassName}
                        />
                    </label>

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
                            {loading ? "Đang lưu..." : mode === "create" ? "Tạo mới" : "Lưu thay đổi"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
