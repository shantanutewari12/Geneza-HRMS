import { z } from "zod";

const serverEnvSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z
        .string()
        .refine((value) => /^postgres(ql)?:\/\//.test(value), "must be a postgres:// or postgresql:// URL"),
    AUTH_SECRET: z.string().min(32, "must be at least 32 characters (generate with `openssl rand -base64 32`)"),
    AUTH_URL: z.url().optional(),
    STORAGE_DIR: z.string().min(1).default("./storage"),
    /** Reverse-geocoding endpoint (Nominatim-compatible) used to turn a punch position into a city and state. */
    REVERSE_GEOCODE_URL: z.url().default("https://nominatim.openstreetmap.org/reverse"),
    LLM_PROVIDER: z.enum(["huggingface", "groq", "extractive"]).default("huggingface"),
    LLM_MODEL: z.string().min(1).optional(),
    HF_API_TOKEN: z.string().min(1).optional(),
    /** Free-tier generative chat alternative when HF Inference Providers require credits. */
    GROQ_API_KEY: z.string().min(1).optional(),
    EMBEDDING_MODEL: z.string().min(1).default("sentence-transformers/all-MiniLM-L6-v2"),
});

const clientEnvSchema = z.object({
    NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Geneza HRMS"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type ClientEnv = z.infer<typeof clientEnvSchema>;

// Only variable names and validation messages are reported, never the offending values (they may be secrets).
function formatIssues(error: z.ZodError): string {
    return error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; ");
}

function parseWith<T extends z.ZodType>(schema: T, input: unknown, label: string): z.infer<T> {
    const result = schema.safeParse(input);
    if (!result.success) {
        throw new Error(`Invalid ${label} environment variables: ${formatIssues(result.error)}`);
    }
    return result.data;
}

export function parseServerEnv(input: Record<string, unknown>): ServerEnv {
    return parseWith(serverEnvSchema, input, "server");
}

export function parseClientEnv(input: Record<string, unknown>): ClientEnv {
    return parseWith(clientEnvSchema, input, "client");
}
