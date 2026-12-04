import { getAiApiKey, getAiBaseUrl, getEmbeddingConfig } from "@/lib/env";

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

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "to", "of", "in", "on",
  "at", "by", "for", "with", "from", "as", "is", "are", "was", "were", "be", "been", "being",
  "do", "does", "did", "have", "has", "had", "can", "could", "will", "would", "should", "may",
  "might", "must", "i", "me", "my", "we", "our", "you", "your", "he", "she", "it", "they",
  "them", "their", "this", "that", "these", "those", "there", "here", "what", "which", "who",
  "whom", "whose", "when", "where", "why", "how", "not", "no", "yes", "also", "about", "into",
  "over", "under", "up", "down", "out", "off", "any", "all", "some", "more", "most", "other",
  "such", "only", "own", "same", "very", "just", "too", "via", "per", "please", "need", "want",
  "tell", "know", "give", "get", "got", "make", "made", "use", "used", "using", "student",
  "students", "university", "karachi", "ku", "uok",
]);

const SYNONYMS: Record<string, string[]> = {
  id: ["identity", "card"],
  ids: ["identity", "cards"],
  lost: ["missing", "misplaced"],
  missing: ["lost", "misplaced"],
  fees: ["fee", "dues", "payment"],
  fee: ["dues", "payment"],
  books: ["book", "borrow", "library"],
  book: ["borrow", "library"],
  exams: ["exam", "examination"],
  exam: ["examination"],
  teacher: ["faculty", "instructor"],
  teachers: ["faculty", "instructors"],
  counselling: ["counseling"],
  counseling: ["counselling"],
  duplicate: ["replacement", "reissue"],
  reissue: ["replacement", "duplicate"],
  vehicle: ["car", "parking"],
  car: ["vehicle", "parking"],
  sticker: ["pass", "permit"],
  pass: ["permit", "sticker"],
  marks: ["score", "result"],
  result: ["marks", "examination"],
  results: ["marks", "examination"],
  complaint: ["report", "misconduct"],
  complain: ["report", "misconduct"],
  hostel: ["accommodation", "dormitory"],
  dormitory: ["hostel", "accommodation"],
  counselor: ["counselling", "guidance"],
  job: ["placement", "career"],
  jobs: ["placement", "career"],
  scholarship: ["financial", "aid", "waiver"],
  waiver: ["financial", "aid", "scholarship"],
  challan: ["voucher", "bank"],
  voucher: ["challan", "bank"],
  bus: ["transport", "shuttle"],
  shuttle: ["transport", "bus"],
  clinic: ["medical", "first", "aid"],
  doctor: ["medical", "clinic"],
  gym: ["sports", "fitness"],
  sports: ["gym", "fitness"],
  mosque: ["masjid", "prayer"],
  masjid: ["mosque", "prayer"],
  cgpr: ["cgpa", "grade"],
  cgpa: ["cgpr", "grade"],
  attendance: ["present", "classes"],
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2019']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stem(token: string): string {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && token.endsWith("ing")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ed")) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("es")) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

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
  const tokens = normalize(text).split(" ").filter((t) => t.length > 1 && !STOPWORDS.has(t));
  if (tokens.length === 0) return Array.from(vector);

  const counts = new Map<string, number>();
  for (const raw of tokens) {
    const token = stem(raw);
    if (!token || STOPWORDS.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }

  for (const [token, count] of counts) {
    const weight = 1 + Math.log(count);
    addToken(vector, token, weight, dim);
    for (const synonym of SYNONYMS[token] ?? []) {
      addToken(vector, stem(synonym), weight * 0.45, dim);
    }
  }

  // Light bigram signal helps phrases such as "library card" and "vehicle pass".
  for (let i = 0; i < tokens.length - 1; i++) {
    const a = stem(tokens[i]);
    const b = stem(tokens[i + 1]);
    if (a && b) addToken(vector, `${a}_${b}`, 0.6, dim);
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
