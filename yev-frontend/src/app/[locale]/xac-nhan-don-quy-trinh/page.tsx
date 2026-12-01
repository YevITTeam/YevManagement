import { Suspense } from "react";
import WorkflowApprovalConfirmPage from "@/modules/workflow/components/public-confirm/WorkflowApprovalConfirmPage";

// Public route opened from the Workflow pending-approval email; no SPA login.
export default function Page() {
    return (
        <Suspense fallback={<div className="py-16 text-center text-sm text-fg-muted">Đang tải...</div>}>
            <WorkflowApprovalConfirmPage />
        </Suspense>
    );
}
