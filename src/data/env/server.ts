import "server-only";
import { parseServerEnv } from "@/data/env/schema";

export const serverEnv = parseServerEnv(process.env);
