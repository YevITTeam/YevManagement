"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OrgUnitDto } from "@/modules/workflow/types/org-unit.dto";
import type { OrgLevelDto } from "@/modules/workflow/types/org-level.dto";
import { useDialogReset } from "@/modules/common/hooks/useDialogReset";
import { StyledSelect } from "@/components/ui/StyledSelect";

export interface OrgUnitFormValues {
    code: string;
    nameVn: string;
    nameJp: string | null;
    orgLevelId: number;
    parentId: number | null;
    sortOrder: number;
}

// Label pre-indented by tree depth.
export interface FlatOrgUnitOption {
    id: number;
    label: string;
}

interface OrgUnitFormProps {
    isOpen: boolean;
    mode: "create" | "edit";
    initial?: OrgUnitDto | null;
    defaultParentId?: number | null;
    defaultOrgLevelId?: number | null;
    defaultSortOrder?: number;
    orgLevels: OrgLevelDto[];
    parentOptions: FlatOrgUnitOption[];
    loading?: boolean;
    onClose: () => void;
    onSubmit: (values: OrgUnitFormValues) => void | Promise<void>;
}

const fieldLabelClassName = "mb-1.5 block text-xs font-semibold uppercase tracking-[0.15em] text-fg-muted";
const fieldClassName =
    "h-10 w-full rounded-lg border border-line bg-card px-3 text-sm text-fg outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring disabled:cursor-not-allowed disabled:bg-sunken";

export default function OrgUnitForm({
    isOpen,
    mode,
    initial,
    defaultParentId = null,
    defaultOrgLevelId = null,
    defaultSortOrder = 0,
    orgLevels,
    parentOptions,
    loading = false,
    onClose,
    onSubmit,
}: OrgUnitFormProps) {
    const t = useTranslations("Workflow.OrgUnit");
    const tCommon = useTranslations("Common");

    const emptyValues: OrgUnitFormValues = {
        code: "",
        nameVn: "",
        nameJp: "",
        orgLevelId: defaultOrgLevelId ?? orgLevels[0]?.id ?? 0,
        parentId: defaultParentId,
        sortOrder: defaultSortOrder,
    };

    const [values, setValues] = useState<OrgUnitFormValues>(emptyValues);

    useDialogReset(isOpen, initial, (current) => {
        setValues(
            current
                ? {
                      code: current.code,
                      nameVn: current.nameVn,
                      nameJp: current.nameJp ?? "",
                      orgLevelId: current.orgLevelId,
                      parentId: current.parentId,
                      sortOrder: current.sortOrder,
                  }
                : emptyValues
        );
    });

    if (!isOpen) return null;

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!values.code.trim() || !values.nameVn.trim() || !values.orgLevelId) return;
        onSubmit({ ...values, nameJp: values.nameJp?.trim() ? values.nameJp.trim() : null });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={() => !loading && onClose()} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="org-unit-form-title"
                className="z-60 mx-4 w-full max-w-md rounded-xl border border-line bg-card p-6 shadow-xl"
            >
                <div className="mb-4 flex items-center justify-between border-b border-line pb-4">
                    <h3 id="org-unit-form-title" className="text-lg font-semibold text-fg">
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
                        <span className={fieldLabelClassName}>{t("fieldCode")}</span>
                        <input
                            value={values.code}
                            onChange={(event) => setValues((current) => ({ ...current, code: event.target.value }))}
                            placeholder={t("fieldCodePlaceholder")}
                            disabled={loading}
                            autoFocus
                            required
                            className={`${fieldClassName} max-w-40`}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldNameVn")}</span>
                        <input
                            value={values.nameVn}
                            onChange={(event) => setValues((current) => ({ ...current, nameVn: event.target.value }))}
                            placeholder={t("fieldNameVnPlaceholder")}
                            disabled={loading}
                            required
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldNameJp")}</span>
                        <input
                            value={values.nameJp ?? ""}
                            onChange={(event) => setValues((current) => ({ ...current, nameJp: event.target.value }))}
                            placeholder={t("fieldNameJpPlaceholder")}
                            disabled={loading}
                            className={fieldClassName}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldOrgLevel")}</span>
                        <StyledSelect
                            value={values.orgLevelId}
                            onChange={(orgLevelId) => setValues((current) => ({ ...current, orgLevelId }))}
                            disabled={loading}
                            options={[
                                { value: 0, label: t("fieldOrgLevelPlaceholder"), disabled: true },
                                ...orgLevels.map((level) => ({ value: level.id, label: `${level.levelNumber} — ${level.nameVn}` })),
                            ]}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldParent")}</span>
                        <StyledSelect
                            value={values.parentId ?? 0}
                            onChange={(parentId) => setValues((current) => ({ ...current, parentId: parentId === 0 ? null : parentId }))}
                            disabled={loading}
                            options={[{ value: 0, label: t("fieldParentNone") }, ...parentOptions.map((option) => ({ value: option.id, label: option.label }))]}
                        />
                    </label>

                    <label className="block">
                        <span className={fieldLabelClassName}>{t("fieldSortOrder")}</span>
                        <input
                            type="number"
                            value={values.sortOrder}
                            onChange={(event) => setValues((current) => ({ ...current, sortOrder: Number(event.target.value) }))}
                            disabled={loading}
                            className={`${fieldClassName} max-w-24`}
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
