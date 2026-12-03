import { MapPinIcon, MapPinOffIcon } from "lucide-react";
import { formatPlace, type Place } from "@/features/attendance/utils/place";
import { cn } from "@/lib/utils";

export type PunchLocationView = Place & {
    status: "SHARED" | "DENIED" | "UNAVAILABLE";
    accuracyM: number | null;
};

/**
 * Where a punch was made, as a place name ("Lucknow, Uttar Pradesh, India"), or why there is none. Corrections have
 * no capture at all, so a null location renders nothing.
 */
export function PunchLocation({ location, className }: { location: PunchLocationView | null; className?: string }) {
    if (!location) return null;

    if (location.status !== "SHARED") {
        return (
            <span className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}>
                <MapPinOffIcon className="size-3 shrink-0" aria-hidden />
                {location.status === "DENIED" ? "Location blocked" : "No location"}
            </span>
        );
    }

    return (
        <span className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}>
            <MapPinIcon className="size-3 shrink-0" aria-hidden />
            {formatPlace(location) ?? "Location shared"}
        </span>
    );
}
