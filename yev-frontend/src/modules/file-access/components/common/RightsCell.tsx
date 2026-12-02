import { AppliesTo, RightsLevel } from "@/modules/file-access/types/file-access.dto";
import { LEVEL_NAMES, rightsText, scopeText } from "@/modules/file-access/lib/rights";

// Level named like the Windows Security tab; the individual rights are in the hover text, "Applies to" under it when not the default.
export default function RightsCell({ level, rightsMask, rights, appliesTo, accessType }: {
    level: RightsLevel;
    rightsMask: number;
    rights: string;
    appliesTo: AppliesTo;
    accessType: string;
}) {
    const scope = scopeText(appliesTo);
    const deny = accessType === "Deny";
    return (
        <div title={rightsText(rightsMask, rights)}>
            <div className={`font-medium ${deny ? "text-danger" : "text-fg"}`}>
                {deny ? "Deny · " : ""}
                {LEVEL_NAMES[level]}
            </div>
            {scope && <div className="text-xs text-fg-subtle">{scope}</div>}
        </div>
    );
}
