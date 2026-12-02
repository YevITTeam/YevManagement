import { Suspense } from "react";

import AdvisorPage from "@/modules/file-access/components/advisor/AdvisorPage";

// useSearchParams needs a Suspense boundary under static export.
export default function FileAccessAdvisorPage() {
    return (
        <Suspense>
            <AdvisorPage />
        </Suspense>
    );
}
