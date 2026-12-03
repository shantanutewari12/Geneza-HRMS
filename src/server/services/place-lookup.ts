import "server-only";
import { serverEnv } from "@/data/env/server";
import { createPlaceResolver } from "@/server/services/geocoding";

/** The app's reverse-geocoder, shared by every request so its cache and rate spacing apply process-wide. */
export const resolvePlace = createPlaceResolver({ endpoint: serverEnv.REVERSE_GEOCODE_URL });
