import { z } from "zod";

const envSchema = z.object({
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_ANON_KEY: z.string().min(1).optional(),

  AI_API_KEY: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  AI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  AI_CHAT_MODEL: z.string().default("gpt-4o-mini"),
  AI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  AI_MODE: z.enum(["auto", "llm", "fallback"]).default("auto"),
  EMBEDDING_PROVIDER: z.enum(["local", "openai"]).default("local"),
  EMBEDDING_DIM: z.coerce.number().int().min(64).max(1536).default(384),

  JAVA_BIN: z.string().default("java"),
  JAVA_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
  ROUTE_SPEED_MPS: z.coerce.number().min(0.5).max(3).default(1.25),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (!cached) {
    cached = envSchema.parse(process.env);
  }
  return cached;
}

export class ConfigurationError extends Error {
  code = "CONFIGURATION_ERROR";
  status = 503;

  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

export function getSupabaseConfig(): { url: string; serviceRoleKey: string } {
  const env = getEnv();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new ConfigurationError(
      "Supabase is not configured. Copy .env.example to .env.local and run `supabase start`, then paste the API URL and service_role key.",
    );
  }
  return { url: env.SUPABASE_URL, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY };
}

export function getAiApiKey(): string | null {
  const env = getEnv();
  return env.AI_API_KEY ?? env.OPENAI_API_KEY ?? null;
}

export function isLlmEnabled(): boolean {
  const env = getEnv();
  if (env.AI_MODE === "fallback") return false;
  return Boolean(getAiApiKey());
}

export function getAiBaseUrl(): string {
  return getEnv().AI_BASE_URL.replace(/\/+$/, "");
}

export function getEmbeddingConfig(): {
  provider: "local" | "openai";
  model: string;
  dim: number;
} {
  const env = getEnv();
  if (env.EMBEDDING_PROVIDER === "openai" && !getAiApiKey()) {
    throw new ConfigurationError(
      "EMBEDDING_PROVIDER=openai requires AI_API_KEY or OPENAI_API_KEY.",
    );
  }
  return {
    provider: env.EMBEDDING_PROVIDER,
    model: env.EMBEDDING_PROVIDER === "openai" ? env.AI_EMBEDDING_MODEL : "ku-compass-hash-384",
    dim: env.EMBEDDING_DIM,
  };
}
