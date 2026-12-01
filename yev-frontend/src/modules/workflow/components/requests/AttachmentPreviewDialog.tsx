"use client";

import { useEffect, useState } from "react";
import { X, Download, AlertTriangle } from "lucide-react";
import { toast } from "react-toastify";
import { useTranslations } from "next-intl";

import { WorkflowRequestApi } from "@/modules/workflow/api/workflow-request.api";
import type { WorkflowAttachmentDto } from "@/modules/workflow/types/workflow-request.dto";
import { useFetchEffect } from "@/modules/common/hooks/useFetchEffect";

interface AttachmentPreviewDialogProps {
    attachment: WorkflowAttachmentDto;
    onClose: () => void;
}

type PreviewKind = "image" | "pdf" | "unsupported";

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"];

// Browser-sent contentType is unreliable (e.g. octet-stream), so fall back to the extension.
// Only images and PDF are previewed since browsers render them natively.
function getPreviewKind(contentType: string, fileName: string): PreviewKind {
    if (contentType.startsWith("image/")) return "image";
    if (contentType === "application/pdf") return "pdf";

    const ext = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
    if (IMAGE_EXTENSIONS.includes(ext)) return "image";
    if (ext === ".pdf") return "pdf";
    return "unsupported";
}

export default function AttachmentPreviewDialog({ attachment, onClose }: AttachmentPreviewDialogProps) {
    const t = useTranslations("Workflow.WorkflowRequest");
    const tCommon = useTranslations("Common");
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [kind, setKind] = useState<PreviewKind>("unsupported");

    const { isLoading, error } = useFetchEffect(
        () => WorkflowRequestApi.downloadAttachment(attachment.id),
        [attachment.id],
        (result) => {
            setBlobUrl(URL.createObjectURL(result.blob));
            setKind(getPreviewKind(attachment.contentType, attachment.originalFileName));
        },
        t("previewLoadError"),
        (message) => toast.error(message)
    );

    // Blob URLs must be revoked or each preview leaks memory.
    useEffect(() => {
        return () => {
            if (blobUrl) URL.revokeObjectURL(blobUrl);
        };
    }, [blobUrl]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const handleDownload = () => {
        if (!blobUrl) return;
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = attachment.originalFileName;
        link.click();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 motion-safe:dialog-in">
            <div className="fixed inset-0 bg-black/60" onClick={onClose} />

            <div role="dialog" aria-modal="true" className="z-10 flex h-full max-h-[90vh] w-full max-w-4xl flex-col rounded-xl bg-card shadow-xl">
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
                    <p className="min-w-0 truncate text-sm font-semibold text-fg">{attachment.originalFileName}</p>
                    <div className="flex shrink-0 items-center gap-1.5">
                        <button
                            onClick={handleDownload}
                            disabled={!blobUrl}
                            title={t("downloadButton")}
                            className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-fg transition hover:bg-fill disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Download className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t("downloadButton")}</span>
                        </button>
                        <button onClick={onClose} aria-label={tCommon("close")} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-fill">
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                </div>

                <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-sunken p-2 sm:p-4">
                    {isLoading ? (
                        <p className="text-sm text-fg-muted">{t("previewLoading")}</p>
                    ) : error || !blobUrl ? (
                        <p className="text-sm text-danger">{error ?? t("previewLoadError")}</p>
                    ) : kind === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element -- blob URL, unsupported by next/image
                        <img src={blobUrl} alt={attachment.originalFileName} className="max-h-full max-w-full bg-white object-contain" />
                    ) : kind === "pdf" ? (
                        <iframe src={blobUrl} title={attachment.originalFileName} className="h-full w-full rounded-lg border border-line bg-card" />
                    ) : (
                        <div className="flex flex-col items-center gap-2 text-center">
                            <AlertTriangle className="h-8 w-8 text-[#8a5a00] dark:text-warn" />
                            <p className="text-sm text-fg-muted">{t("previewUnsupported")}</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
