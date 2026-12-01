"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { DeviceDepartmentApi } from "@/modules/pc-management/api/device-department.api";
import type { DeviceDepartmentDto } from "@/modules/pc-management/types/device-department.dto";
import type { DeviceGroupDto } from "@/modules/pc-management/types/device-group.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { SearchableSelect, type SelectOption } from "@/components/ui/SearchableSelect";
import { RequiredMark } from "@/components/ui/RequiredMark";

export interface DeviceGroupFormValues {
    departmentId: number;
    groupCode: string;
    groupName: string;
}

interface DeviceGroupFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: DeviceGroupDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: DeviceGroupFormValues) => void | Promise<void>;
}

const emptyValues: DeviceGroupFormValues = { departmentId: 0, groupCode: "", groupName: "" };

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

// Every group must belong to a department.
export default function DeviceGroupForm({ isOpen, mode, initial, loading = false, onClose, onSubmit }: DeviceGroupFormProps) {
    const t = useTranslations("Asset.DeviceGroup");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<DeviceGroupFormValues>(emptyValues);
    const [departments, setDepartments] = useState<DeviceDepartmentDto[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        DeviceDepartmentApi.getAllDeviceDepartments()
            .then((data) => setDepartments(data))
            .catch((err) => console.error(err));
    }, [isOpen]);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? { departmentId: current.departmentId, groupCode: current.groupCode, groupName: current.groupName }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const departmentOptions: SelectOption[] = departments.map((d) => ({
        value: d.id,
        label: d.departmentName,
        searchText: d.departmentName.toLowerCase(),
    }));

    const handleChange = (field: keyof DeviceGroupFormValues, value: string | number) => {
        setValues((current) => ({ ...current, [field]: value }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.departmentId || !values.groupCode.trim() || !values.groupName.trim()) return;
        onSubmit(values);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="device-group-form-title"
                className="z-60 mx-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="device-group-form-title" className="text-lg font-semibold text-fg">
                        {mode === "create" ? t("createTitle") : t("editTitle")}
                    </h3>
                    <button
                        type="button"
                        onClick={() => !loading && onClose()}
                        className="cursor-pointer text-fg-muted transition hover:text-fg"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldDepartment")}<RequiredMark /></span>
                        <SearchableSelect
                            options={departmentOptions}
                            value={values.departmentId || ""}
                            onChange={(v) => handleChange("departmentId", v === "" ? 0 : v)}
                            placeholder={t("fieldDepartmentPlaceholder")}
                            disabled={loading}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldCode")}<RequiredMark /></span>
                        <input
                            value={values.groupCode}
                            onChange={(event) => handleChange("groupCode", event.target.value)}
                            placeholder={t("fieldCodePlaceholder")}
                            disabled={loading}
                            autoFocus
                            required
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldName")}<RequiredMark /></span>
                        <input
                            value={values.groupName}
                            onChange={(event) => handleChange("groupName", event.target.value)}
                            placeholder={t("fieldNamePlaceholder")}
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
                            {tCommon("cancel")}
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="cursor-pointer rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading ? t("saving") : mode === "create" ? t("createSubmit") : t("updateSubmit")}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
