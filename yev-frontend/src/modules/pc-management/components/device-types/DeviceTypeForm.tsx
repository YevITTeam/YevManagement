"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DeviceTypeDto } from "@/modules/pc-management/types/device-type.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { RequiredMark } from "@/components/ui/RequiredMark";
import { StyledSelect } from "@/components/ui/StyledSelect";

export interface DeviceTypeFormValues {
    typeCode: string;
    typeName: string;
    serverCheckCategory: number | null;
    requiresQrScan: boolean;
    includedInInventory: boolean;
}

// Mirrors BE Asset.Domain.Enums.ServerCheckCategory.
const SERVER_CHECK_CATEGORY_OPTIONS = [
    { value: 0, labelKey: "serverCheckCategoryServer" },
    { value: 1, labelKey: "serverCheckCategoryNetwork" },
    { value: 2, labelKey: "serverCheckCategoryUps" },
] as const;

interface DeviceTypeFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: DeviceTypeDto | null;
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: DeviceTypeFormValues) => void | Promise<void>;
}

const emptyValues: DeviceTypeFormValues = { typeCode: "", typeName: "", serverCheckCategory: null, requiresQrScan: false, includedInInventory: true };

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

export default function DeviceTypeForm({ isOpen, mode, initial, loading = false, onClose, onSubmit }: DeviceTypeFormProps) {
    const t = useTranslations("Asset.DeviceType");
    const tCommon = useTranslations("Common");
    const [values, setValues] = useState<DeviceTypeFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? {
                    typeCode: current.typeCode,
                    typeName: current.typeName,
                    serverCheckCategory: current.serverCheckCategory ?? null,
                    requiresQrScan: current.requiresQrScan ?? false,
                    includedInInventory: current.includedInInventory ?? true,
                }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const handleChange = (field: "typeCode" | "typeName", value: string) => {
        setValues((current) => ({ ...current, [field]: value }));
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.typeCode.trim() || !values.typeName.trim()) return;
        onSubmit(values);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="device-type-form-title"
                className="z-60 mx-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="device-type-form-title" className="text-lg font-semibold text-fg">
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

                <form onSubmit={handleSubmit} className="space-y-4">
                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldCode")}<RequiredMark /></span>
                        <input
                            value={values.typeCode}
                            onChange={(event) => handleChange("typeCode", event.target.value)}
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
                            value={values.typeName}
                            onChange={(event) => handleChange("typeName", event.target.value)}
                            placeholder={t("fieldNamePlaceholder")}
                            disabled={loading}
                            required
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldServerCheckCategory")}</span>
                        <StyledSelect
                            value={values.serverCheckCategory ?? ""}
                            onChange={(v) => setValues((current) => ({ ...current, serverCheckCategory: v === "" ? null : v }))}
                            disabled={loading}
                            triggerClassName={`${fieldClassName} pr-9`}
                            options={[
                                { value: "" as const, label: t("serverCheckCategoryNone") },
                                ...SERVER_CHECK_CATEGORY_OPTIONS.map((option) => ({ value: option.value as number, label: t(option.labelKey) })),
                            ]}
                        />
                    </label>

                    {values.serverCheckCategory !== null && (
                        <label className="flex cursor-pointer items-start gap-2">
                            <input
                                type="checkbox"
                                checked={values.requiresQrScan}
                                onChange={(event) => setValues((current) => ({ ...current, requiresQrScan: event.target.checked }))}
                                disabled={loading}
                                className="mt-0.5 h-4 w-4 cursor-pointer accent-[#e3000f]"
                            />
                            <span>
                                <span className="block text-sm font-semibold text-fg">{t("fieldRequiresQrScan")}</span>
                                <span className="block text-xs text-fg-subtle">{t("fieldRequiresQrScanHint")}</span>
                            </span>
                        </label>
                    )}

                    <label className="flex cursor-pointer items-start gap-2">
                        <input
                            type="checkbox"
                            checked={values.includedInInventory}
                            onChange={(event) => setValues((current) => ({ ...current, includedInInventory: event.target.checked }))}
                            disabled={loading}
                            className="mt-0.5 h-4 w-4 cursor-pointer accent-[#e3000f]"
                        />
                        <span>
                            <span className="block text-sm font-semibold text-fg">{t("fieldIncludedInInventory")}</span>
                            <span className="block text-xs text-fg-subtle">{t("fieldIncludedInInventoryHint")}</span>
                        </span>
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
