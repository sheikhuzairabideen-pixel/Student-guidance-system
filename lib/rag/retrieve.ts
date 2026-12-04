import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { embedText } from "@/lib/rag/embeddings";
import { retrieveHandbookLocal } from "@/lib/rag/local-retrieve";
import type { RetrievedChunk } from "@/lib/types";

interface ChunkRow {
  id: string;
  page_start: number;
  page_end: number;
  section: string | null;
  content: string;
  score?: number;
  vector_score?: number;
  text_score?: number;
}

function mapRow(row: ChunkRow, fallbackScore = 0): RetrievedChunk {
  return {
    id: row.id,
    pageStart: row.page_start,
    pageEnd: row.page_end,
    section: row.section,
    content: row.content,
    score: Number(row.score ?? fallbackScore),
    vectorScore: Number(row.vector_score ?? 0),
    textScore: Number(row.text_score ?? 0),
  };
}

function coversPage(chunk: RetrievedChunk, page: number): boolean {
  return chunk.pageStart <= page && chunk.pageEnd >= page;
}

/**
 * Hybrid retrieval from Supabase (pgvector + full-text). If the local stack is
 * not running, fall back to an in-memory lexical/vector index built from the same
 * handbook text so the assistant remains usable.
 *
 * `preferredPages` come from the curated office directory. Boosting them keeps
 * citations on the page that actually defines the procedure (e.g. p. 25 for
 * verification) instead of a page that merely mentions a similar word.
 */
export async function retrieveHandbook(
  query: string,
  matchCount = 6,
  preferredPages: number[] = [],
): Promise<RetrievedChunk[]> {
  try {
    const embedding = await embedText(query);
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.rpc("match_handbook_chunks", {
      query_embedding: embedding,
      query_text: query,
      match_count: matchCount,
    });

    if (error) throw new Error(error.message);
    const rows = (data ?? []) as ChunkRow[];
    if (rows.length === 0) throw new Error("no chunks returned");

    let chunks = rows.map((row) => mapRow(row));

    const preferred = Array.from(new Set(preferredPages.filter((page) => page > 0)));
    const missing = preferred.filter((page) => !chunks.some((chunk) => coversPage(chunk, page)));
    if (missing.length > 0) {
      const { data: extras } = await supabase
        .from("handbook_chunks")
        .select("id,page_start,page_end,section,content")
        .in("page_start", missing)
        .limit(missing.length * 2);
      if (extras) {
        chunks = [...chunks, ...(extras as ChunkRow[]).map((row) => mapRow(row, 0.4))];
      }
    }

    if (preferred.length > 0) {
      chunks = chunks.map((chunk) => {
        const matchesPreferred = preferred.some((page) => coversPage(chunk, page));
        return matchesPreferred ? { ...chunk, score: chunk.score + 0.25 } : chunk;
      });
    }

    return chunks
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(matchCount, preferred.length));
  } catch (error) {
    console.warn(
      "[rag] database retrieval unavailable, using local index:",
      error instanceof Error ? error.message : error,
    );
    return retrieveHandbookLocal(query, matchCount, preferredPages);
  }
}
