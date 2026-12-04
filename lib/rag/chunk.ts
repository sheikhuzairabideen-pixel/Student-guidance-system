import { cleanHandbookText } from "@/lib/text";

export interface HandbookChunk {
  index: number;
  pageStart: number;
  pageEnd: number;
  section: string | null;
  content: string;
  tokenCount: number;
}

const MAX_WORDS = 220;
const OVERLAP_WORDS = 40;
const SMALL_WORDS = new Set([
  "a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with", "&", "/",
]);

interface PageBlock {
  page: number;
  lines: string[];
}

function splitPages(raw: string): PageBlock[] {
  const blocks: PageBlock[] = [];
  const regex = /===PAGE\s+(\d+)===/g;
  const matches: Array<{ page: number; start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    matches.push({ page: Number(match[1]), start: match.index, end: regex.lastIndex });
  }
  matches.forEach((entry, index) => {
    const next = matches[index + 1];
    const body = raw.slice(entry.end, next ? next.start : raw.length);
    blocks.push({ page: entry.page, lines: body.split(/\r?\n/) });
  });
  return blocks;
}

function isHeading(line: string): boolean {
  const value = line.trim();
  if (value.length < 3 || value.length > 90) return false;
  if (/^[•?*\-–—]/.test(value)) return false;
  if (/^\d/.test(value)) return false;
  if (/[.!?,:;]$/.test(value)) return false;
  if (/[0-9]$/.test(value)) return false;
  if (/^https?:/i.test(value) || value.includes("@")) return false;
  if (/^STUDENT HANDBOOK 2026/i.test(value)) return false;

  const words = value.split(/\s+/);
  if (words.length > 9) return false;
  const first = words[0];
  if (!first || !/^[A-Z]/.test(first)) return false;

  const significant = words.filter((word) => !SMALL_WORDS.has(word.toLowerCase().replace(/[()]/g, "")));
  if (significant.length === 0) return false;
  const capitalized = significant.filter((word) => /^[A-Z]/.test(word)).length;
  return capitalized / significant.length >= 0.7;
}

interface SectionBlock {
  heading: string | null;
  lines: string[];
}

function splitSections(lines: string[]): SectionBlock[] {
  const sections: SectionBlock[] = [];
  let heading: string | null = null;
  let current: string[] = [];

  for (const line of lines) {
    if (isHeading(line)) {
      if (current.some((value) => value.trim().length > 0)) {
        sections.push({ heading, lines: current });
      }
      heading = line.trim();
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.some((value) => value.trim().length > 0)) {
    sections.push({ heading, lines: current });
  }

  return sections.length > 0 ? sections : [{ heading: null, lines }];
}

function fallbackSection(lines: string[]): string | null {
  for (const line of lines) {
    const value = line.trim();
    if (!value) continue;
    if (/^STUDENT HANDBOOK 2026/i.test(value)) continue;
    if (value.length < 4 || value.length > 90) return null;
    if (/[.!?]$/.test(value)) return null;
    if (/^https?:/i.test(value)) return null;
    if (/^\d+$/.test(value)) return null;
    return value;
  }
  return null;
}

/**
 * Split the handbook into section-aware, page-scoped chunks. Keeping sections
 * separate means a passage about verification is not diluted by unrelated
 * headings on the same page. Page numbers are preserved for citations.
 *
 * Image-only annex pages (55–61) produce no text and are skipped.
 */
export function chunkHandbook(raw: string): HandbookChunk[] {
  const pages = splitPages(raw);
  const chunks: HandbookChunk[] = [];
  let index = 0;

  for (const page of pages) {
    for (const section of splitSections(page.lines)) {
      const cleaned = cleanHandbookText(section.lines.join("\n"));
      if (cleaned.replace(/\s/g, "").length < 40) continue;

      const words = cleaned.split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      const sectionName = section.heading ?? fallbackSection(section.lines);

      for (let start = 0; start < words.length; start += MAX_WORDS - OVERLAP_WORDS) {
        const slice = words.slice(start, start + MAX_WORDS);
        if (slice.length < 6) break;
        chunks.push({
          index: index++,
          pageStart: page.page,
          pageEnd: page.page,
          section: sectionName,
          content: slice.join(" "),
          tokenCount: slice.length,
        });
        if (start + MAX_WORDS >= words.length) break;
      }
    }
  }

  return chunks;
}

export function handbookPageCount(raw: string): number {
  return splitPages(raw).length;
}
