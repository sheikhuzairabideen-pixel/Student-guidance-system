import "server-only";
import { getAiApiKey, getAiBaseUrl, getEnv, isLlmEnabled } from "@/lib/env";

export interface LlmResult {
  text: string;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  error?: { message?: string };
}

async function requestCompletion(input: {
  system: string;
  user: string;
  json: boolean;
  maxTokens: number;
  temperature: number;
}): Promise<Response> {
  const apiKey = getAiApiKey();
  if (!apiKey) throw new Error("Missing AI API key.");
  const env = getEnv();
  const body: Record<string, unknown> = {
    model: env.AI_CHAT_MODEL,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
    temperature: input.temperature,
    max_tokens: input.maxTokens,
  };
  if (input.json) body.response_format = { type: "json_object" };

  return fetch(`${getAiBaseUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "X-Title": "KU Compass",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
}

/**
 * OpenAI-compatible chat completion. Returns null when no key is configured or
 * when the provider fails, so callers can fall back to the deterministic path.
 */
export async function chatCompletion(input: {
  system: string;
  user: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}): Promise<LlmResult | null> {
  if (!isLlmEnabled()) return null;

  const payload = {
    system: input.system,
    user: input.user,
    json: input.json ?? false,
    maxTokens: input.maxTokens ?? 900,
    temperature: input.temperature ?? 0.2,
  };

  try {
    let response = await requestCompletion(payload);
    if (!response.ok && payload.json && [400, 404, 422].includes(response.status)) {
      // Some OpenAI-compatible providers do not implement response_format.
      response = await requestCompletion({ ...payload, json: false });
    }
    if (!response.ok) {
      const body = await response.text();
      console.warn(`[ai] completion failed (${response.status}): ${body.slice(0, 300)}`);
      return null;
    }

    const json = (await response.json()) as ChatCompletionResponse;
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) {
      console.warn("[ai] completion returned no content", json.error?.message ?? "");
      return null;
    }

    return {
      text,
      model: getEnv().AI_CHAT_MODEL,
      usage: json.usage
        ? {
            promptTokens: json.usage.prompt_tokens,
            completionTokens: json.usage.completion_tokens,
            totalTokens: json.usage.total_tokens,
          }
        : undefined,
    };
  } catch (error) {
    console.warn("[ai] completion error:", error instanceof Error ? error.message : error);
    return null;
  }
}

export function parseJsonObject<T = unknown>(text: string): T | null {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
