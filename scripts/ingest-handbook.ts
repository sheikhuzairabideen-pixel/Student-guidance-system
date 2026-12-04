import { readFileSync } from "node:fs";
import path from "node:path";
import { loadEnv } from "./env";

loadEnv();

import { getEmbeddingConfig } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { chunkHandbook, handbookPageCount } from "@/lib/rag/chunk";
import { embedTexts } from "@/lib/rag/embeddings";

const BATCH_SIZE = 24;

export async function runIngest(): Promise<void> {
  const file = path.join(process.cwd(), "data", "handbook.txt");
  const raw = readFileSync(file, "utf8");
  const pages = handbookPageCount(raw);
  const chunks = chunkHandbook(raw);

  if (chunks.length === 0) {
    throw new Error("No handbook text found. Check data/handbook.txt.");
  }

  console.log(`Parsed ${pages} pages → ${chunks.length} chunks.`);
  console.log("Embedding chunks...");

  const { provider, model, dim } = getEmbeddingConfig();
  const embeddings = await embedTexts(
    chunks.map((chunk) => `${chunk.section ?? ""} ${chunk.content}`.trim()),
  );

  if (embeddings.length !== chunks.length) {
    throw new Error("Embedding count does not match chunk count.");
  }
  if (embeddings[0].length !== dim) {
    throw new Error(
      `Embedding dimension mismatch: expected ${dim}, got ${embeddings[0].length}. ` +
        "Check EMBEDDING_DIM and the database vector(384) column.",
    );
  }

  const supabase = getSupabaseAdmin();

  const { data: document, error: documentError } = await supabase
    .from("handbook_documents")
    .upsert(
      {
        title: "Student Handbook 2026",
        version: "2026",
        source_file: "data/handbook.pdf",
        page_count: pages,
        chunk_count: chunks.length,
        embedding_provider: provider,
        embedding_model: model,
        embedding_dim: dim,
      },
      { onConflict: "title,version" },
    )
    .select("id")
    .single();

  if (documentError || !document) {
    throw new Error(`Could not upsert handbook document: ${documentError?.message ?? "no row"}`);
  }

  const documentId = document.id as string;

  const { error: deleteError } = await supabase
    .from("handbook_chunks")
    .delete()
    .eq("document_id", documentId);
  if (deleteError) {
    throw new Error(`Could not clear old chunks: ${deleteError.message}`);
  }

  for (let start = 0; start < chunks.length; start += BATCH_SIZE) {
    const batch = chunks.slice(start, start + BATCH_SIZE);
    const rows = batch.map((chunk) => ({
      document_id: documentId,
      chunk_index: chunk.index,
      page_start: chunk.pageStart,
      page_end: chunk.pageEnd,
      section: chunk.section,
      content: chunk.content,
      token_count: chunk.tokenCount,
      embedding: embeddings[chunk.index],
    }));

    const { error } = await supabase.from("handbook_chunks").insert(rows);
    if (error) {
      throw new Error(`Chunk insert failed at ${start}: ${error.message}`);
    }
    console.log(`  inserted ${Math.min(start + BATCH_SIZE, chunks.length)}/${chunks.length}`);
  }

  const { error: updateError } = await supabase
    .from("handbook_documents")
    .update({ chunk_count: chunks.length, ingested_at: new Date().toISOString() })
    .eq("id", documentId);
  if (updateError) {
    throw new Error(`Could not finalise document: ${updateError.message}`);
  }

  console.log(`Done. ${chunks.length} chunks ingested with ${provider}:${model} (${dim}d).`);
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/ingest-handbook.ts")) {
  runIngest().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
