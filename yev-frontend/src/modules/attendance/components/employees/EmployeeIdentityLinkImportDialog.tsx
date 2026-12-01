"use client";

import { useRef, useState } from "react";
import { BadgeCheck, Check, Download, FileSpreadsheet, Loader2, PenLine, UserCog, UserPlus, X, type LucideIcon } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { EmployeeIdentityLinkImportApi } from "@/modules/attendance/api/employee-identity-link-import.api";
import type {
    EmployeeIdentityLinkImportConfirmResultDto,
    EmployeeIdentityLinkImportPreviewResultDto,
    EmployeeIdentityLinkImportRowDto,
} from "@/modules/attendance/types/employee-identity-link-import.dto";
import ExportFilteredButton from "./ExportFilteredButton";
import type { EmployeeExportFilter } from "@/modules/attendance/types/employee-import.dto";
import { getApiErrorMessage } from "@/lib/apiError";
import InfoTooltip from "@/components/ui/InfoTooltip";
import { IconButton, IconFlag } from "@/components/ui/ListToolbar";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/common/EmptyState";

// Icon + number; the meaning sits in the title.
function IconCount({ icon: Icon, label, count }: { icon: LucideIcon; label: string; count: number }) {
    return (
        <span className="inline-flex items-center gap-1 text-fg-muted" title={label} aria-label={label}>
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {count}
        </span>
    );
}

interface EmployeeIdentityLinkImportDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onImported: () => void;
    exportFilter: EmployeeExportFilter;
}

// Confirm re-sends the original File (kept in state), not rows, because rows may embed signature images.
export default function EmployeeIdentityLinkImportDialog({ isOpen, onClose, onImported, exportFilter }: EmployeeIdentityLinkImportDialogProps) {
    const t = useTranslations("Attendance.Employee");
    const tCommon = useTranslations("Common");
    const [file, setFile] = useState<File | null>(null);
    const [isPreviewing, setIsPreviewing] = useState(false);
    const [isConfirming, setIsConfirming] = useState(false);
    const [preview, setPreview] = useState<EmployeeIdentityLinkImportPreviewResultDto | null>(null);
    const [result, setResult] = useState<EmployeeIdentityLinkImportConfirmResultDto | null>(null);
    const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!isOpen) return null;

    const isBusy = isPreviewing || isConfirming;

    const resetState = () => {
        setFile(null);
        setPreview(null);
        setResult(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleClose = () => {
        if (isBusy) return;
        const hadResult = result !== null;
        resetState();
        onClose();
        if (hadResult) onImported();
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setFile(event.target.files?.[0] ?? null);
        setPreview(null);
        setResult(null);
    };

    const handlePreview = async () => {
        if (!file) {
            toast.error(t("identityLinkChooseErrorNoFile"));
            return;
        }
        setIsPreviewing(true);
        try {
            const previewResult = await EmployeeIdentityLinkImportApi.preview(file);
            setPreview(previewResult);
            if (previewResult.invalidRows > 0) {
                toast.warn(t("identityLinkWarnInvalidRows", { count: previewResult.invalidRows }));
            } else {
                toast.success(t("identityLinkPreviewSuccess", { count: previewResult.totalRows }));
            }
        } catch (err) {
            toast.error(getApiErrorMessage(err, t("identityLinkPreviewError")));
        } finally {
            setIsPreviewing(false);
        }
    };

    const handleConfirm = async () => {
        if (!file || !preview || preview.rows.length === 0) {
            toast.error(t("identityLinkNoRowsError"));
            return;
        }
        setIsConfirming(true);
        try {
            const confirmResult = await EmployeeIdentityLinkImportApi.confirm(file);
            setResult(confirmResult);
            toast.success(
                t("identityLinkConfirmSuccess", {
                    success: confirmResult.successCount,
                    created: confirmResult.createdIdentityUserCount,
                    emails: confirmResult.emailSetCount,
                    signatures: confirmResult.signatureSetCount,
                }) + (confirmResult.skippedCount > 0 ? t("identityLinkConfirmSuccessSkipped", { skipped: confirmResult.skippedCount }) : ".")
            );
            if (confirmResult.jobTitleAssignedCount > 0 || confirmResult.coordinatorAddedCount > 0) {
                toast.info(
                    t("identityLinkConfirmSuccessExtra", {
                        jobTitles: confirmResult.jobTitleAssignedCount,
                        coordinators: confirmResult.coordinatorAddedCount,
                    })
                );
            }
        } catch (err) {
            toast.error(getApiErrorMessage(err, t("identityLinkConfirmError")));
        } finally {
            setIsConfirming(false);
        }
    };

    const canConfirm = preview !== null && preview.rows.length > 0 && result === null;

    const handleDownloadTemplate = async () => {
        setIsDownloadingTemplate(true);
        try {
            const { blob, fileName } = await EmployeeIdentityLinkImportApi.downloadTemplate();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName ?? "Mau_Import_LienKetTaiKhoan.xlsx";
            link.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            toast.error(getApiErrorMessage(err, t("importTemplateError")));
        } finally {
            setIsDownloadingTemplate(false);
        }
    };

    const rows: EmployeeIdentityLinkImportRowDto[] = preview?.rows ?? [];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/40" onClick={handleClose} />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="import-identity-link-title"
                className="z-60 mx-4 flex max-h-[85vh] w-full max-w-6xl flex-col rounded-xl border border-line bg-card shadow-xl"
            >
                <div className="flex items-center justify-between border-b border-line p-6 pb-4">
                    <div className="flex items-center gap-1.5">
                        <h3 id="import-identity-link-title" className="text-lg font-semibold text-fg">
                            {t("identityLinkImportTitle")}
                        </h3>
                        <InfoTooltip text={t("identityLinkImportDescription")} />
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={isBusy}
                        className="cursor-pointer text-fg-muted transition hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={tCommon("close")}
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {result ? (
                    <div className="flex-1 overflow-auto p-6">
                        <div className="mb-4 flex flex-wrap items-center gap-4 rounded-lg border border-line bg-sunken px-4 py-3 text-sm">
                            <span className="font-semibold text-emerald-600">
                                {t("identityLinkConfirmSuccess", {
                                    success: result.successCount,
                                    created: result.createdIdentityUserCount,
                                    emails: result.emailSetCount,
                                    signatures: result.signatureSetCount,
                                })}
                            </span>
                            {(result.jobTitleAssignedCount > 0 || result.coordinatorAddedCount > 0) && (
                                <span className="text-fg-muted">
                                    {t("identityLinkConfirmSuccessExtra", {
                                        jobTitles: result.jobTitleAssignedCount,
                                        coordinators: result.coordinatorAddedCount,
                                    })}
                                </span>
                            )}
                            <span className={result.skippedCount > 0 ? "font-semibold text-danger" : "text-fg-muted"}>
                                {t("importSkippedCount", { count: result.skippedCount })}
                            </span>
                        </div>

                        {result.skippedRows.length > 0 && (
                            <div>
                                <h4 className="mb-2 text-sm font-semibold text-danger">{t("importSkippedRowsTitle")}</h4>
                                <table className="min-w-full border-collapse text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-line bg-brand-tint font-semibold uppercase tracking-[0.1em] text-danger">
                                            <th className="whitespace-nowrap px-3 py-2">{t("importColRow")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("importColCode")}</th>
                                            <th className="px-3 py-2">{t("importColError")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {result.skippedRows.map((row) => (
                                            <tr key={row.rowNumber} className="border-b border-line-soft">
                                                <td className="whitespace-nowrap px-3 py-2 font-semibold text-fg">{row.rowNumber}</td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg">{row.employeeCode}</td>
                                                <td className="px-3 py-2 text-danger">{row.errors.join("; ")}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx"
                                onChange={handleFileChange}
                                disabled={isBusy}
                                className="flex-1 text-sm text-fg file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-sunken file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-fg hover:file:bg-fill"
                            />
                            <button
                                type="button"
                                onClick={handlePreview}
                                disabled={!file || isBusy}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isPreviewing && <Loader2 className="h-4 w-4 animate-spin" />}
                                {t("importPreviewButton")}
                            </button>
                            <IconButton icon={Download} label={tCommon("downloadTemplate")} onClick={handleDownloadTemplate} disabled={isDownloadingTemplate} />
                            <ExportFilteredButton download={() => EmployeeIdentityLinkImportApi.exportLinks(exportFilter)} fallbackFileName="LienKetTaiKhoan.xlsx" />
                        </div>

                        {preview && (
                            <div className="flex flex-wrap items-center gap-4 border-b border-line bg-sunken px-4 py-3 text-xs font-semibold">
                                <span className="text-fg">{t("importSummaryTotal", { count: preview.totalRows })}</span>
                                <span className="text-emerald-600">{t("importSummaryValid", { count: preview.validRows })}</span>
                                <span
                                    className={preview.invalidRows > 0 ? "text-danger" : "text-fg-muted"}
                                    title={preview.invalidRows > 0 ? t("importSummaryHint") : undefined}
                                >
                                    {t("importSummaryInvalid", { count: preview.invalidRows })}
                                </span>
                                <IconCount icon={UserPlus} label={t("identityLinkSummaryNewAccounts", { count: preview.newIdentityUserCount })} count={preview.newIdentityUserCount} />
                                <IconCount icon={PenLine} label={t("identityLinkSummarySignatures", { count: preview.rowsWithSignatureCount })} count={preview.rowsWithSignatureCount} />
                                <IconCount icon={BadgeCheck} label={t("identityLinkSummaryJobTitles", { count: preview.rowsWithJobTitleCount })} count={preview.rowsWithJobTitleCount} />
                                <IconCount icon={UserCog} label={t("identityLinkSummaryCoordinators", { count: preview.rowsWithCoordinatorCount })} count={preview.rowsWithCoordinatorCount} />
                            </div>
                        )}

                        <div className="flex-1 overflow-auto p-2">
                            {rows.length === 0 ? (
                                isPreviewing ? (
                                    <div className="space-y-2 p-2">
                                        {Array.from({ length: 6 }, (_, i) => (
                                            <Skeleton key={i} className="h-6 w-full" />
                                        ))}
                                    </div>
                                ) : (
                                    <EmptyState icon={FileSpreadsheet} title={t("importNoPreviewYet")} />
                                )
                            ) : (
                                <table className="min-w-full border-collapse text-left text-xs">
                                    <thead>
                                        <tr className="border-b border-line bg-sunken font-semibold uppercase tracking-[0.1em] text-fg-muted">
                                            <th className="whitespace-nowrap px-3 py-2">{t("importColRow")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("importColCode")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("identityLinkColUserName")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("importColEmail")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("identityLinkColJobTitle")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("identityLinkColCoordinator")}</th>
                                            <th className="whitespace-nowrap px-3 py-2">{t("identityLinkColSignature")}</th>
                                            <th className="min-w-[200px] px-3 py-2">{t("importColError")}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.map((row) => (
                                            <tr
                                                key={row.rowNumber}
                                                className={`border-b border-line-soft ${!row.isValid ? "bg-brand-tint" : ""}`}
                                            >
                                                <td className="whitespace-nowrap px-3 py-2 font-semibold text-fg">{row.rowNumber}</td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg">
                                                    {row.employeeCode} {row.resolvedEmployeeFullName ? `— ${row.resolvedEmployeeFullName}` : ""}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg-muted">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        {row.userName ?? "-"}
                                                        {!row.identityUserAlreadyExists && <IconFlag icon={UserPlus} label={t("identityLinkStatusNew")} tone="success" />}
                                                    </span>
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg-muted">{row.email ?? "-"}</td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg-muted">{row.resolvedJobTitleName ?? "-"}</td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg-muted">
                                                    {row.isCoordinator
                                                        ? (row.coordinatorScopeDescription ?? (
                                                              <Check className="h-4 w-4 text-emerald-600" role="img" aria-label={t("identityLinkColCoordinator")} />
                                                          ))
                                                        : "-"}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-2 text-fg-muted">
                                                    {row.hasSignatureImage ? (
                                                        <PenLine className="h-4 w-4 text-emerald-600" role="img" aria-label={t("identityLinkColSignature")} />
                                                    ) : (
                                                        "-"
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-danger">{row.errors.join("; ") || "-"}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </>
                )}

                <div className="flex justify-end gap-3 border-t border-line p-4">
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={isBusy}
                        className="cursor-pointer rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {result ? tCommon("close") : tCommon("cancel")}
                    </button>
                    {!result && (
                        <button
                            type="button"
                            onClick={handleConfirm}
                            disabled={!canConfirm || isBusy}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#e3000f] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#b40009] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isConfirming && <Loader2 className="h-4 w-4 animate-spin" />}
                            {tCommon("import")}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
