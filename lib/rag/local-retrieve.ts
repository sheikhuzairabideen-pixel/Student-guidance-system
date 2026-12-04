import { readFileSync } from "node:fs";
import path from "node:path";
import { localEmbedding } from "@/lib/rag/embeddings";
import { chunkHandbook, type HandbookChunk } from "@/lib/rag/chunk";
import { normalizeText, tokenize } from "@/lib/text";
import type { RetrievedChunk } from "@/lib/types";

interface LocalEntry {
  chunk: HandbookChunk;
  embedding: number[];
  tokens: string[];
}

interface LocalIndex {
  entries: LocalEntry[];
  df: Map<string, number>;
  avgLength: number;
}

let localIndex: LocalIndex | null = null;

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function loadLocalIndex(): LocalIndex {
  if (localIndex) return localIndex;
  const file = path.join(process.cwd(), "data", "handbook.txt");
  const raw = readFileSync(file, "utf8");
  const chunks = chunkHandbook(raw);

  const df = new Map<string, number>();
  const entries: LocalEntry[] = chunks.map((chunk) => {
    const text = `${chunk.section ?? ""} ${chunk.content}`;
    const tokens = tokenize(text);
    for (const token of new Set(tokens)) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
    return {
      chunk,
      embedding: localEmbedding(text, 384),
      tokens,
    };
  });

  const avgLength =
    entries.reduce((sum, entry) => sum + entry.tokens.length, 0) / Math.max(entries.length, 1);

  localIndex = { entries, df, avgLength };
  return localIndex;
}

function bm25(
  queryTokens: string[],
  docTokens: string[],
  df: Map<string, number>,
  totalDocs: number,
  avgLength: number,
): number {
  if (docTokens.length === 0 || queryTokens.length === 0) return 0;
  const k1 = 1.5;
  const b = 0.75;
  const tf = new Map<string, number>();
  for (const token of docTokens) tf.set(token, (tf.get(token) ?? 0) + 1);

  let score = 0;
  for (const term of new Set(queryTokens)) {
    const frequency = tf.get(term);
    if (!frequency) continue;
    const docFreq = df.get(term) ?? 0;
    const idf = Math.log(1 + (totalDocs - docFreq + 0.5) / (docFreq + 0.5));
    const denominator = frequency + k1 * (1 - b + (b * docTokens.length) / avgLength);
    score += idf * ((frequency * (k1 + 1)) / denominator);
  }
  return score;
}

/**
 * In-memory hybrid retrieval over the bundled handbook. Used when the local
 * Supabase stack is unavailable; also makes retrieval testable offline.
 *
 * Ranking combines a deterministic hashed embedding with BM25, which keeps rare
 * policy terms (e.g. "verification") from being drowned out by repeated words.
 */
export function retrieveHandbookLocal(
  query: string,
  matchCount = 6,
  preferredPages: number[] = [],
): RetrievedChunk[] {
  const index = loadLocalIndex();
  const queryEmbedding = localEmbedding(query, 384);
  const queryTokens = tokenize(query);
  const normalizedQuery = normalizeText(query);
  const preferred = new Set(preferredPages);

  const scored = index.entries.map((entry) => {
    const vectorScore = cosine(queryEmbedding, entry.embedding);
    const lexical = bm25(queryTokens, entry.tokens, index.df, index.entries.length, index.avgLength);
    const normalizedLexical = lexical / (lexical + 1.5);
    const phraseBoost = normalizedQuery.length > 6 && normalizeText(entry.chunk.content).includes(normalizedQuery)
      ? 0.15
      : 0;
    const pageBoost = preferred.has(entry.chunk.pageStart) ? 0.25 : 0;
    const score = 0.42 * vectorScore + 0.48 * normalizedLexical + phraseBoost + pageBoost;

    return {
      id: `local-${entry.chunk.index}`,
      pageStart: entry.chunk.pageStart,
      pageEnd: entry.chunk.pageEnd,
      section: entry.chunk.section,
      content: entry.chunk.content,
      score,
      vectorScore,
      textScore: lexical,
    } satisfies RetrievedChunk;
  });

  return scored
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(matchCount, 20)));
}
