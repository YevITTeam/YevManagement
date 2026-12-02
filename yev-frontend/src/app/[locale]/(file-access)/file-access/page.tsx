import { Suspense } from "react";
import FolderPermissionsPage from "@/modules/file-access/components/folders/FolderPermissionsPage";

// useSearchParams needs a Suspense boundary under static export.
export default function Page() {
    return (
        <Suspense>
            <FolderPermissionsPage />
        </Suspense>
    );
}
