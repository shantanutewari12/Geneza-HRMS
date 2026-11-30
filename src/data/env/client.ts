import { parseClientEnv } from "@/data/env/schema";

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them into the client bundle.
export const clientEnv = parseClientEnv({
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
});
