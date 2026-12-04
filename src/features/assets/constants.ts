export const ASSET_CATEGORIES = ["LAPTOP", "MONITOR", "ACCESSORY", "OTHER"] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];
export const ASSET_CATEGORY_LABELS: Record<AssetCategory, string> = {
    LAPTOP: "Laptop",
    MONITOR: "Monitor",
    ACCESSORY: "Accessory",
    OTHER: "Other",
};

export const ASSET_STATUSES = ["AVAILABLE", "ASSIGNED", "MAINTENANCE", "RETIRED"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
    AVAILABLE: "Available",
    ASSIGNED: "Assigned",
    MAINTENANCE: "Maintenance",
    RETIRED: "Retired",
};
