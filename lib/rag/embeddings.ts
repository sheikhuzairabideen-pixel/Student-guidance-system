import { getAiApiKey, getAiBaseUrl, getEmbeddingConfig } from "@/lib/env";
import { stemToken, tokenize } from "@/lib/text";

/**
 * Embedding layer.
 *
 * Default: a deterministic 384-d hashed lexical embedding (no network, no API
 * key). It is intentionally paired with PostgreSQL full-text search so retrieval
 * stays strong without a hosted model.
 *
 * Optional: any OpenAI-compatible /embeddings endpoint. `text-embedding-3-small`
 * supports a `dimensions` parameter, so the database column stays vector(384).
 * The provider used at ingest time MUST match the provider used at query time.
 */

// Keys are compared against *stemmed* tokens (see lib/text stemToken), because
// tokenize() normalises and stems before this map is consulted.
const SYNONYMS: Record<string, string[]> = {
  id: ["identity", "card"],
  lost: ["missing", "misplaced"],
  miss: ["lost", "misplaced"],
  fee: ["dues", "payment"],
  book: ["borrow", "library"],
  exam: ["examination"],
  teacher: ["faculty", "instructor"],
  counsel: ["guidance"],
  duplicate: ["replacement", "reissue"],
  reissue: ["replacement", "duplicate"],
  vehicle: ["car", "parking"],
  car: ["vehicle", "parking"],
  sticker: ["pass", "permit"],
  pass: ["permit", "sticker"],
  mark: ["score", "result"],
  result: ["mark", "examination"],
  complaint: ["report", "misconduct"],
  complain: ["report", "misconduct"],
  hostel: ["accommodation", "dormitory"],
  job: ["placement", "career"],
  scholarship: ["financial", "aid", "waiver"],
  waiver: ["financial", "aid", "scholarship"],
  challan: ["voucher", "bank"],
  voucher: ["challan", "bank"],
  bus: ["transport", "shuttle"],
  shuttle: ["transport", "bus"],
  clinic: ["medical", "first", "aid"],
  doctor: ["medical", "clinic"],
  gym: ["sport", "fitness"],
  sport: ["gym", "fitness"],
  mosque: ["masjid", "prayer"],
  masjid: ["mosque", "prayer"],
  cgpr: ["cgpa", "grade"],
  cgpa: ["cgpr", "grade"],
  attend: ["present", "class"],
};

function fnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function addToken(vector: Float64Array, token: string, weight: number, dim: number) {
  if (!token) return;
  const hash = fnv1a(token);
  const index = hash % dim;
  const sign = (hash & 0x80000000) === 0 ? 1 : -1;
  vector[index] += sign * weight;
}

export function localEmbedding(text: string, dim = 384): number[] {
  const vector = new Float64Array(dim);
  // Shared with BM25 and answer scoring so "verification", "verified" and
  // "verify" all collapse to the same token at ingest and query time.
  const tokens = tokenize(text);
  if (tokens.length === 0) return Array.from(vector);

  const counts = new Map<string, number>();
  for (const token of tokens) {
    if (!token) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  for (const [token, count] of counts) {
    const weight = 1 + Math.log(count);
    addToken(vector, token, weight, dim);
    for (const synonym of SYNONYMS[token] ?? []) {
      addToken(vector, stemToken(synonym), weight * 0.45, dim);
    }
  }

  // Light bigram signal helps phrases such as "library card" and "vehicle pass".
  for (let i = 0; i < tokens.length - 1; i++) {
    addToken(vector, `${tokens[i]}_${tokens[i + 1]}`, 0.6, dim);
  }

  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vector[i] * vector[i];
  norm = Math.sqrt(norm);
  if (norm === 0) return Array.from(vector);
  for (let i = 0; i < dim; i++) vector[i] /= norm;
  return Array.from(vector);
}

async function openAiEmbeddings(texts: string[]): Promise<number[][]> {
  const apiKey = getAiApiKey();
  if (!apiKey) throw new Error("Missing AI_API_KEY for OpenAI embeddings.");
  const { model, dim } = getEmbeddingConfig();
  const response = await fetch(`${getAiBaseUrl()}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, input: texts, dimensions: dim }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Embedding request failed (${response.status}): ${body.slice(0, 300)}`);
  }
  const json = (await response.json()) as { data?: Array<{ embedding: number[] }> };
  if (!json.data || json.data.length !== texts.length) {
    throw new Error("Embedding response did not match the number of inputs.");
  }
  return json.data.map((row) => {
    if (row.embedding.length !== dim) {
      throw new Error(`Embedding dimension mismatch: expected ${dim}, got ${row.embedding.length}.`);
    }
    return row.embedding;
  });
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const { provider, dim } = getEmbeddingConfig();
  if (provider === "openai") return openAiEmbeddings(texts);
  return texts.map((text) => localEmbedding(text, dim));
}

export async function embedText(text: string): Promise<number[]> {
  const [embedding] = await embedTexts([text]);
  return embedding;
}

export function embeddingFingerprint(): string {
  const { provider, model, dim } = getEmbeddingConfig();
  return `${provider}:${model}:${dim}`;
}
