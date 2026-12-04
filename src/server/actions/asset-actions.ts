"use server";

import {
    assignAssetSchema,
    createAssetSchema,
    listAssetsSchema,
    listMyAssetsSchema,
    returnAssetSchema,
    updateAssetSchema,
} from "@/features/assets/schemas";
import { secureAction } from "@/server/actions/secure";
import {
    assignAsset,
    createAsset,
    listManagedAssets,
    listMyAssets,
    returnAsset,
    updateAsset,
} from "@/server/services/assets";

export const listMyAssetsAction = secureAction({
    permission: ["asset:view:self", "asset:manage"],
    schema: listMyAssetsSchema,
    handler: ({ actor, input }) => listMyAssets({ actor, filter: input }),
});

export const listManagedAssetsAction = secureAction({
    permission: "asset:manage",
    schema: listAssetsSchema,
    handler: ({ actor, input }) => listManagedAssets({ actor, filter: input }),
});

export const createAssetAction = secureAction({
    permission: "asset:manage",
    schema: createAssetSchema,
    handler: ({ actor, input }) => createAsset({ actor, input }),
});

export const updateAssetAction = secureAction({
    permission: "asset:manage",
    schema: updateAssetSchema,
    handler: ({ actor, input }) => updateAsset({ actor, input }),
});

export const assignAssetAction = secureAction({
    permission: "asset:manage",
    schema: assignAssetSchema,
    handler: ({ actor, input }) => assignAsset({ actor, input }),
});

export const returnAssetAction = secureAction({
    permission: "asset:manage",
    schema: returnAssetSchema,
    handler: ({ actor, input }) => returnAsset({ actor, input }),
});
