import "server-only";
import { buildSystemPrompt, buildUserPrompt, FALLBACK_INTRO } from "@/lib/ai/prompts";
import { chatCompletion, parseJsonObject } from "@/lib/ai/provider";
import type { IntentResult } from "@/lib/ai/intent";
import type { LlmNavigationSignal } from "@/lib/navigation/decide";
import { cleanHandbookText, overlapScore, shortExcerpt, splitSentences, tokenize } from "@/lib/text";
import type { ChatMessage, Citation, Office, RetrievedChunk } from "@/lib/types";

export interface GroundedAnswer {
  answer: string;
  citations: Citation[];
  followUps: string[];
  mode: "llm" | "extractive";
  llm: LlmNavigationSignal | null;
}

interface LlmAnswerPayload {
  answer?: unknown;
  citations?: unknown;
  needs_visit?: unknown;
  office_slug?: unknown;
  visit_reason?: unknown;
  confidence?: unknown;
  clarification?: unknown;
  follow_ups?: unknown;
}

const GAP_ANSWER =
  "The Student Handbook 2026 does not cover that directly. Please contact the relevant office or email studentadvisor@uok.edu.pk for guidance.";

function allowedPages(chunks: RetrievedChunk[]): Map<number, RetrievedChunk> {
  const pages = new Map<number, RetrievedChunk>();
  for (const chunk of chunks) {
    for (let page = chunk.pageStart; page <= chunk.pageEnd; page++) {
      if (!pages.has(page)) pages.set(page, chunk);
    }
  }
  return pages;
}

function citationForChunk(chunk: RetrievedChunk): Citation {
  return {
    page: chunk.pageStart,
    pageEnd: chunk.pageEnd,
    section: chunk.section,
    excerpt: shortExcerpt(chunk.content, 260),
    score: Math.round(chunk.score * 1000) / 1000,
  };
}

function buildCitations(chunks: RetrievedChunk[], requested: number[]): Citation[] {
  const pages = allowedPages(chunks);
  const result: Citation[] = [];
  const seen = new Set<string>();

  for (const page of requested) {
    const chunk = pages.get(page);
    if (!chunk) continue;
    const key = `${chunk.id}:${chunk.pageStart}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ ...citationForChunk(chunk), page });
  }

  if (result.length === 0) {
    for (const chunk of chunks.slice(0, 3)) {
      const key = `${chunk.id}:${chunk.pageStart}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(citationForChunk(chunk));
    }
  }

  return result;
}

function sanitizeAnswer(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/^```(?:markdown|text)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1400);
}

function hasPageReference(answer: string): boolean {
  return /\(p{1,2}\.\s*\d+(?:\s*[–-]\s*\d+)?\)/i.test(answer);
}

function appendCitation(answer: string, citations: Citation[]): string {
  if (hasPageReference(answer) || citations.length === 0) return answer;
  const page = citations[0].page;
  return `${answer.replace(/[.\s]+$/, "")} (p. ${page}).`;
}

function sanitizeFollowUps(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length >= 6 && item.length <= 120)
    .slice(0, 3);
}

function sanitizeSlug(value: unknown, offices: Office[]): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim().toLowerCase();
  return offices.some((office) => office.slug === slug) ? slug : null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.min(1, value));
  }
  return null;
}

function defaultFollowUps(intent: IntentResult, office: Office | null): string[] {
  if (intent.kind === "clarify") {
    return ["I'm in the Faculty of Science", "I'm in the Faculty of Arts & Social Sciences"];
  }
  if (office) {
    const questions = [
      "What documents should I bring?",
      "What are the office timings?",
    ];
    if (office.requiresVisit) questions.unshift("Show me the walking route");
    return questions.slice(0, 3);
  }
  return [
    "What does the handbook say about attendance?",
    "How do I check my examination result?",
  ];
}

function buildLlmSignal(payload: LlmAnswerPayload, offices: Office[]): LlmNavigationSignal {
  const needsVisit =
    typeof payload.needs_visit === "boolean" ? payload.needs_visit : null;
  return {
    needsVisit,
    officeSlug: sanitizeSlug(payload.office_slug, offices),
    visitReason:
      typeof payload.visit_reason === "string" && payload.visit_reason.trim().length > 0
        ? payload.visit_reason.trim().slice(0, 300)
        : null,
    confidence: toNumber(payload.confidence),
    clarification:
      typeof payload.clarification === "string" && payload.clarification.trim().length > 2
        ? payload.clarification.trim().slice(0, 300)
        : null,
  };
}

/** The table of contents is a list of headings, not an answer. */
function isContentsChunk(chunk: RetrievedChunk): boolean {
  const section = chunk.section?.trim().toLowerCase() ?? "";
  const content = chunk.content.trim().toLowerCase();
  return section === "contents" || section === "table of contents" || content.startsWith("contents ");
}

interface SentenceCandidate {
  sentence: string;
  score: number;
  chunk: RetrievedChunk;
  hits: number;
}

/** Extract the most relevant handbook sentences when no LLM is configured. */
function extractiveAnswer(
  message: string,
  chunks: RetrievedChunk[],
): { answer: string; citations: Citation[] } {
  // Never quote the contents page or image-only pages.
  const usable = chunks.filter((chunk) => !isContentsChunk(chunk));
  if (usable.length === 0) {
    return { answer: GAP_ANSWER, citations: [] };
  }

  const queryTokens = tokenize(message);
  const informative = queryTokens.filter((token) => token.length >= 3);
  if (informative.length === 0) {
    return { answer: GAP_ANSWER, citations: [] };
  }

  const candidates: SentenceCandidate[] = [];
  for (const chunk of usable.slice(0, 6)) {
    for (const sentence of splitSentences(chunk.content)) {
      const sentenceTokens = new Set(tokenize(sentence));
      let hits = 0;
      let strongHit = false;
      for (const token of informative) {
        if (!sentenceTokens.has(token)) continue;
        hits++;
        if (token.length >= 6) strongHit = true;
      }
      if (hits === 0) continue;

      const score =
        overlapScore(queryTokens, sentence) +
        chunk.score * 0.6 +
        hits * 0.05 +
        (strongHit ? 0.1 : 0);
      candidates.push({ sentence, score, chunk, hits });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Relevance gate: at least one meaningful query term must actually appear in
  // the retrieved text. If nothing matches, say the handbook doesn't cover it
  // instead of quoting an unrelated passage.
  const matched = new Set<string>();
  for (const candidate of candidates) {
    const sentenceTokens = new Set(tokenize(candidate.sentence));
    for (const token of informative) {
      if (sentenceTokens.has(token)) matched.add(token);
    }
  }
  if (candidates.length === 0 || matched.size === 0) {
    return { answer: GAP_ANSWER, citations: [] };
  }

  const chosen: SentenceCandidate[] = [];
  const seenSentences = new Set<string>();
  for (const candidate of candidates) {
    const fingerprint = candidate.sentence.toLowerCase().slice(0, 80);
    if (seenSentences.has(fingerprint)) continue;
    seenSentences.add(fingerprint);
    chosen.push(candidate);
    if (chosen.length >= 3) break;
  }

  const parts = chosen.map(
    (candidate) => `${candidate.sentence.replace(/\s+/g, " ").trim()} (p. ${candidate.chunk.pageStart})`,
  );
  const answer = `${FALLBACK_INTRO}, ${parts.join(" ")}`.replace(/\s+/g, " ").trim();

  const citations: Citation[] = [];
  const seenPages = new Set<number>();
  for (const candidate of chosen) {
    if (seenPages.has(candidate.chunk.pageStart)) continue;
    seenPages.add(candidate.chunk.pageStart);
    citations.push(citationForChunk(candidate.chunk));
  }

  return { answer, citations };
}

/**
 * Produce a grounded answer. The LLM path is preferred, but every field is
 * validated against retrieved passages and the curated office list before it
 * reaches the client. If the model returns nothing usable, extraction is used.
 */
export async function generateGroundedAnswer(input: {
  message: string;
  history: ChatMessage[];
  chunks: RetrievedChunk[];
  offices: Office[];
  intent: IntentResult;
}): Promise<GroundedAnswer> {
  const { message, history, chunks, offices, intent } = input;

  if (chunks.length > 0) {
    const completion = await chatCompletion({
      system: buildSystemPrompt(offices),
      user: buildUserPrompt({ message, history, chunks }),
      json: true,
      maxTokens: 900,
      temperature: 0.2,
    });

    if (completion) {
      const payload = parseJsonObject<LlmAnswerPayload>(completion.text);
      if (payload) {
        const answer = sanitizeAnswer(payload.answer);
        if (answer.length >= 12) {
          const requestedPages = Array.isArray(payload.citations)
            ? payload.citations
                .map((value) => (typeof value === "number" ? Math.trunc(value) : Number(value)))
                .filter((value) => Number.isInteger(value) && value > 0)
            : [];
          const citations = buildCitations(chunks, requestedPages);
          const llm = buildLlmSignal(payload, offices);
          const followUps = sanitizeFollowUps(payload.follow_ups);
          return {
            answer: appendCitation(answer, citations),
            citations,
            followUps: followUps.length > 0 ? followUps : defaultFollowUps(intent, null),
            mode: "llm",
            llm,
          };
        }
      }
    }
  }

  const extracted = extractiveAnswer(message, chunks);
  const office =
    offices.find((item) => item.slug === intent.officeSlug) ?? null;

  return {
    answer: cleanHandbookText(extracted.answer),
    citations: extracted.citations,
    followUps: defaultFollowUps(intent, office),
    mode: "extractive",
    llm: null,
  };
}

export { GAP_ANSWER };
