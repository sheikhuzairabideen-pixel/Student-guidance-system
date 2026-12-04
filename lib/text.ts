const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "to", "of", "in", "on",
  "at", "by", "for", "with", "from", "as", "is", "are", "was", "were", "be", "been", "being",
  "do", "does", "did", "have", "has", "had", "can", "could", "will", "would", "should", "may",
  "might", "must", "i", "me", "my", "we", "our", "you", "your", "he", "she", "it", "they",
  "them", "their", "this", "that", "these", "those", "there", "here", "what", "which", "who",
  "whom", "whose", "when", "where", "why", "how", "not", "no", "yes", "also", "about", "into",
  "over", "under", "up", "down", "out", "off", "any", "all", "some", "more", "most", "other",
  "such", "only", "own", "same", "very", "just", "too", "via", "per", "please", "need", "want",
  "tell", "know", "give", "get", "got", "make", "made", "use", "used", "using", "during",
  // Domain-generic words. They appear on nearly every page, so they carry no signal;
  // removing them prevents questions like "best pizza near the university" from
  // matching a random handbook paragraph just because it mentions Karachi.
  "student", "students", "university", "karachi", "ku", "uok", "college", "campus",
  "information", "info", "best", "good", "great", "top", "favorite", "favourite",
  "someone", "something", "anything", "everything", "place", "places", "thing", "things",
]);

/**
 * Map common morphological variants onto one base form. Kept deliberately small
 * and explicit: it covers the vocabulary that matters for student procedures
 * without the false merges a full stemmer can introduce.
 */
const BASE_FORMS: Record<string, string> = {
  verification: "verify",
  verifying: "verify",
  verified: "verify",
  verifies: "verify",
  verifier: "verify",
  attestation: "attest",
  attested: "attest",
  attestations: "attest",
  recommendation: "recommend",
  recommendations: "recommend",
  accommodation: "hostel",
  accommodations: "hostel",
  dormitory: "hostel",
  dormitories: "hostel",
  registration: "register",
  registered: "register",
  enrollment: "enrol",
  enrolment: "enrol",
  enrolled: "enrol",
  examination: "exam",
  examinations: "exam",
  counselling: "counsel",
  counseling: "counsel",
  counselor: "counsel",
  counsellor: "counsel",
};

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2019']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Light, deterministic normalisation shared by retrieval and answer scoring. */
export function stemToken(token: string): string {
  const mapped = BASE_FORMS[token];
  if (mapped) return mapped;
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 5 && token.endsWith("ing")) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith("ed")) return token.slice(0, -2);
  if (token.length > 4 && /(?:ch|sh|ss|x|z)es$/.test(token)) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string, keepStopwords = false): string[] {
  const tokens = normalizeText(text).split(" ").filter(Boolean);
  if (keepStopwords) return tokens;
  return tokens
    .filter((token) => token.length > 1 && !STOPWORDS.has(token))
    .map(stemToken)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function cleanHandbookText(text: string): string {
  return text
    // The PDF uses private-use glyphs (e.g. U+F0A8) for bullet points.
    .replace(/[\uE000-\uF8FF]/g, " ")
    .replace(/[•▪◦●○‣]/g, " ")
    .replace(/STUDENT HANDBOOK 2026\s*\d+/gi, " ")
    .replace(/===PAGE\s+\d+===/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function splitSentences(text: string): string[] {
  return cleanHandbookText(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20);
}

export function overlapScore(queryTokens: string[], text: string): number {
  if (queryTokens.length === 0) return 0;
  const textTokens = new Set(tokenize(text));
  let hits = 0;
  for (const token of queryTokens) {
    if (textTokens.has(token)) hits++;
    else if (token.length > 4 && text.includes(token.slice(0, -1))) hits += 0.5;
  }
  return hits / Math.sqrt(Math.max(queryTokens.length, 1));
}

export function shortExcerpt(text: string, max = 280): string {
  const clean = cleanHandbookText(text);
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/\s+\S*$/, "")}…`;
}
