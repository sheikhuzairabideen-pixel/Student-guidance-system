import type { Office } from "@/lib/types";
import { normalizeText } from "@/lib/text";

/**
 * Deterministic intent detection.
 *
 * The LLM is allowed to override this, but the app must still behave correctly
 * with no API key. These rules are grounded in the Student Handbook 2026 and the
 * curated office directory, never in internet knowledge.
 */

export interface OfficeMatch {
  office: Office;
  score: number;
  matched: string[];
}

export type IntentKind = "navigate" | "online" | "clarify" | "informational";

export interface IntentResult {
  kind: IntentKind;
  /** True when the student is clearly asking to go somewhere / complete a physical task. */
  navigationLikely: boolean;
  officeSlug: string | null;
  officeName: string | null;
  /** Extra reason to attach to the navigation decision. */
  reason: string | null;
  confidence: number;
  needsLocation: boolean;
  online: boolean;
  clarification: string | null;
  candidates: OfficeMatch[];
}

interface TopicRule {
  id: string;
  patterns: RegExp[];
  kind: IntentKind;
  officeSlug?: string | null;
  online?: boolean;
  clarification?: string;
  reason?: string;
  confidence: number;
  /** Optional guard so e.g. "fee waiver" is not caught by the fee-information rule. */
  exclude?: RegExp[];
}

function phrase(...alternatives: string[]): RegExp {
  const escaped = alternatives
    .map((value) => normalizeText(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .filter(Boolean);
  return new RegExp(`(?:^|\\s)(?:${escaped.join("|")})(?:\\s|$)`, "i");
}

function contains(normalized: string, value: string): boolean {
  const needle = normalizeText(value);
  if (!needle) return false;
  return ` ${normalized} `.includes(` ${needle} `);
}

/**
 * Topic rules are evaluated in order. Online rules come first so that
 * "check my result" never opens a map, while "evaluation dispute" still routes
 * to the Examination Section.
 */
const TOPIC_RULES: TopicRule[] = [
  {
    id: "verification-online",
    patterns: [
      phrase("degree verification", "transcript verification", "verification", "attestation"),
      /\b(verify|verifying)\b.*\b(degree|transcript|documents?|certificate)\b/i,
    ],
    kind: "online",
    officeSlug: "verification-attestation",
    online: true,
    reason:
      "Degree and transcript verification requests are sent by email to verifcation@uok.edu.pk; no campus visit is needed.",
    confidence: 0.95,
  },
  {
    id: "results-online",
    patterns: [
      /\b(check|see|view|find|when|where)\b.*\b(results?|marks|grades?)\b/i,
      phrase("result checking", "check result", "check my result", "see my result", "exam result", "semester result"),
      /\bresults?\b.*\b(declared|announced|published|online)\b/i,
    ],
    kind: "online",
    officeSlug: "controller-examinations",
    online: true,
    reason:
      "Examination results are declared through official University channels and the semester results portal, so no visit is required.",
    confidence: 0.9,
  },
  {
    id: "misconduct-online",
    patterns: [
      /\b(report|reporting|file|submit|make|register)\b.*\b(misconduct|complaint)\b/i,
      phrase("online complaint", "complaint form", "complaint link", "report misconduct"),
    ],
    kind: "online",
    officeSlug: "students-advisor",
    online: true,
    reason:
      "Misconduct can be reported through the University's online complaint form (or by email to the Students' Advisor); a visit is not required to file the report.",
    confidence: 0.85,
  },
  {
    id: "fee-information",
    patterns: [
      /\b(fee|fees|tuition)\b.*\b(structure|amount|amounts|schedule|per credit|cost|how much)\b/i,
      /\bhow much\b.*\b(fee|fees|tuition)\b/i,
      phrase("fee information", "fee structure", "late fee", "late payment"),
    ],
    exclude: [/\b(waiver|scholarship|financial aid|cannot pay|can't pay|afford|hardship|stipend)\b/i],
    kind: "online",
    online: true,
    reason: "Fee amounts and rules are policy information from the handbook; no campus visit is required.",
    confidence: 0.85,
  },
  {
    id: "change-subject",
    patterns: [
      /\bchange\b.*\b(major|minor|subject|subjects|field|programme|program)\b/i,
      phrase("change of major", "change of minor", "change of subject", "subsidiary subject", "change subject"),
    ],
    kind: "clarify",
    online: false,
    clarification:
      "Changing a major or minor is submitted to the Dean of your faculty. Which faculty are you in — Science, or Arts & Social Sciences?",
    reason: "Change-of-subject forms are submitted to the relevant Dean on the prescribed form.",
    confidence: 0.7,
  },
  {
    id: "recommendation-letter",
    patterns: [phrase("recommendation letter", "recommendation letters", "recommendation")],
    kind: "clarify",
    online: false,
    clarification:
      "Recommendation letters are issued by your own department or faculty. Which department are you in (for example, Computer Science/UBIT)?",
    reason: "Recommendation letters are processed by the relevant department's faculty.",
    confidence: 0.7,
  },
  {
    id: "lost-id",
    patterns: [
      /\b(lost|missing|misplaced|stolen|damaged|duplicate|replacement|reissue)\b.*\b(id|identity)\b/i,
      /\b(id|identity)\s*card\b.*\b(lost|missing|duplicate|replacement|reissue|new)\b/i,
      phrase("lost id", "lost card", "duplicate card", "replacement card", "duplicate id", "new id card"),
    ],
    kind: "navigate",
    officeSlug: "students-advisor",
    reason:
      "Replacement student ID cards are applied for at the Office of the Students' Advisor after the prescribed fee is paid.",
    confidence: 0.95,
  },
  {
    id: "vehicle-pass",
    patterns: [
      /\b(vehicle|car|bike|motorcycle|parking)\b.*\b(pass|sticker|permit)\b/i,
      /\b(parking|vehicle)\b.*\b(sticker|permit|pass)\b/i,
      phrase("vehicle pass", "vehicle sticker", "parking pass", "parking sticker", "car pass"),
    ],
    kind: "navigate",
    officeSlug: "campus-security",
    reason:
      "Vehicle pass applications are submitted to the Office of Campus & Security Affairs, and the pass is collected from the Security Office.",
    confidence: 0.95,
  },
  {
    id: "library-card",
    patterns: [
      /\b(library|borrow|issuance|return)\b.*\b(card|membership|book|books|fine|overdue|borrow|return)\b/i,
      /\b(borrow|return|overdue|fine)\b.*\b(book|books|library)\b/i,
      phrase("library card", "membership card", "library membership", "late fine", "lost book"),
    ],
    kind: "navigate",
    officeSlug: "library",
    reason:
      "Library membership cards are issued by the Circulation Section after submitting the prescribed bank voucher; borrowing, returns, and fines are handled there.",
    confidence: 0.95,
  },
  {
    id: "semester-drop",
    patterns: [
      /\b(drop|rejoin|rejoining|withdraw)\b.*\b(semester|studies)\b/i,
      /\b(semester)\b.*\b(drop|rejoin|rejoining|break)\b/i,
      phrase("drop semester", "rejoin semester", "semester drop", "semester rejoining"),
    ],
    kind: "navigate",
    officeSlug: "semester-examination-cell",
    reason:
      "Students apply to drop a semester or rejoin studies using the prescribed form available at the Semester Examination Cell.",
    confidence: 0.95,
  },
  {
    id: "lost-and-found",
    patterns: [
      phrase("lost and found", "lost found", "lost item", "lost property", "found item"),
      /\b(lost|found)\b.*\b(wallet|phone|bag|purse|belongings)\b/i,
    ],
    kind: "navigate",
    officeSlug: "campus-security",
    reason: "Lost items are handed in to and claimed from the Office of Campus & Security Affairs.",
    confidence: 0.9,
  },
  {
    id: "hostel",
    patterns: [phrase("hostel", "hostel accommodation", "warden", "dormitory", "aiwan e liaquat", "residence")],
    kind: "navigate",
    officeSlug: "hostel-administration",
    reason: "Hostel accommodation, eligibility, and resident matters are handled by the hostel administration office.",
    confidence: 0.9,
  },
  {
    id: "medical",
    patterns: [phrase("clinic", "medical", "doctor", "first aid", "sick", "injury", "health")],
    kind: "navigate",
    officeSlug: "medical-clinic",
    reason: "The University Medical Clinic provides first aid and basic medical care on campus during academic hours.",
    confidence: 0.9,
  },
  {
    id: "transport",
    patterns: [phrase("bus", "shuttle", "transport", "pick and drop", "van", "bus route", "bus timing")],
    kind: "navigate",
    officeSlug: "transport-office",
    reason: "Bus routes, shuttle schedules, and pick-and-drop information are handled by the Transport Office at the shuttle depot.",
    confidence: 0.9,
  },
  {
    id: "sports",
    patterns: [phrase("gym", "gymnasium", "sports", "fitness", "tournament", "football", "cricket", "physical education")],
    kind: "navigate",
    officeSlug: "physical-education",
    reason: "Sports facilities and equipment are managed by the Directorate of Physical Education.",
    confidence: 0.85,
  },
  {
    id: "counseling",
    patterns: [phrase("counseling", "counselling", "career", "placement", "job fair", "css preparation", "psychological")],
    kind: "navigate",
    officeSlug: "sgcpb",
    reason: "Academic guidance, career counseling, and placement support are provided by the Guidance, Counseling and Placement Bureau.",
    confidence: 0.9,
  },
  {
    id: "bank",
    patterns: [phrase("bank", "challan", "voucher", "fee deposit", "nbp")],
    kind: "navigate",
    officeSlug: "bank",
    reason: "Bank challans and vouchers are obtained from the National Bank of Pakistan branch on campus.",
    confidence: 0.85,
  },
  {
    id: "cafeteria",
    patterns: [phrase("cafeteria", "canteen", "food court", "dining")],
    kind: "navigate",
    officeSlug: "cafeteria",
    reason: "Cafeterias are physical campus facilities serving food during campus hours.",
    confidence: 0.85,
  },
  {
    id: "international",
    patterns: [phrase("international student", "international students", "foreign student", "foreign students", "exchange student")],
    kind: "navigate",
    officeSlug: "foreign-students-advisor",
    reason: "International and foreign students receive in-person guidance at the Office of the International / Foreign Students' Advisor.",
    confidence: 0.9,
  },
  {
    id: "financial-aid",
    patterns: [
      phrase("financial aid", "fee waiver", "scholarship", "stipend", "hardship"),
      /\b(cannot|can't|unable to)\b.*\b(pay|afford)\b.*\b(fee|fees|dues)\b/i,
    ],
    kind: "navigate",
    officeSlug: "sfao",
    reason: "Financial aid applications and supporting documents are submitted to the Students Financial Aid Office (SFAO).",
    confidence: 0.9,
  },
  {
    id: "exam-dispute",
    patterns: [
      /\b(dispute|recheck|re check|re-evaluat|unfair means|challenge)\b.*\b(exam|evaluation|paper|marks|result)\b/i,
      phrase("evaluation dispute", "recheck paper", "unfair means"),
    ],
    kind: "navigate",
    officeSlug: "controller-examinations",
    reason: "Evaluation disputes are reviewed through the departmental committee and examination section.",
    confidence: 0.9,
  },
  {
    id: "qec-feedback",
    patterns: [phrase("qec", "quality enhancement", "course feedback", "teacher feedback")],
    kind: "online",
    officeSlug: "qec",
    online: true,
    reason: "The Quality Enhancement Cell collects course and teaching feedback; no campus visit is required.",
    confidence: 0.8,
  },
  {
    id: "registration-records",
    patterns: [phrase("registrar", "disciplinary decision", "official record", "record correction")],
    kind: "online",
    officeSlug: "registrar",
    online: true,
    reason: "Registrar records and disciplinary decisions are official correspondence; contact the Registrar's Office rather than visiting for information.",
    confidence: 0.75,
  },
];

const NAVIGATION_PHRASES = [
  "where is",
  "where can i find",
  "how do i get to",
  "how to get to",
  "how do i reach",
  "how to reach",
  "directions to",
  "navigate to",
  "take me to",
  "way to",
  "locate",
  "find the office",
  "show me the",
  "route to",
  "guide me to",
];

const ONLINE_HINTS = [
  "email",
  "e mail",
  "website",
  "web site",
  "online",
  "portal",
  "link",
  "form",
  "download",
];

/** Wording that asks for a policy/fact rather than asking to go somewhere. */
const INFORMATION_QUERY =
  /\b(what|when|why|timing|timings|hours|time|rules?|policy|policies|eligibility|eligible|fine|fines|amount|cost|deadline|last date|procedure|process|allowed|can i|is it|how many|how much|how long)\b/i;

export function isNavigationPhrase(message: string): boolean {
  const normalized = normalizeText(message);
  return NAVIGATION_PHRASES.some((item) => contains(normalized, item));
}

export function hasOnlineHint(message: string): boolean {
  const normalized = normalizeText(message);
  return ONLINE_HINTS.some((item) => contains(normalized, item));
}

/** Score every office against the free-text message. */
export function matchOffices(message: string, offices: Office[]): OfficeMatch[] {
  const normalized = normalizeText(message);
  const tokens = new Set(normalized.split(" ").filter(Boolean));
  const padded = ` ${normalized} `;

  const matches: OfficeMatch[] = offices.map((office) => {
    let score = 0;
    const matched = new Set<string>();

    for (const keyword of office.keywords) {
      const needle = normalizeText(keyword);
      if (needle.length < 3) continue;
      if (needle.includes(" ")) {
        if (padded.includes(` ${needle} `)) {
          score += 2 + needle.split(" ").length * 0.4;
          matched.add(keyword);
        }
      } else if (tokens.has(needle)) {
        score += 1.2;
        matched.add(keyword);
      }
    }

    for (const service of office.services) {
      const needle = normalizeText(service);
      if (!needle || needle.split(" ").length < 2) continue;
      if (padded.includes(` ${needle} `)) {
        score += 1.4;
        matched.add(service);
      }
    }

    const nameTokens = normalizeText(`${office.shortName} ${office.name}`)
      .split(" ")
      .filter((token) => token.length >= 4);
    for (const token of nameTokens) {
      if (tokens.has(token)) {
        score += 0.35;
        matched.add(token);
      }
    }

    return { office, score: Math.round(score * 100) / 100, matched: Array.from(matched) };
  });

  return matches
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score);
}

function applyRule(
  rule: TopicRule,
  normalized: string,
  offices: Office[],
  candidates: OfficeMatch[],
): IntentResult {
  const office = rule.officeSlug ? offices.find((item) => item.slug === rule.officeSlug) ?? null : null;
  const navigationLikely = rule.kind === "navigate";
  return {
    kind: rule.kind,
    navigationLikely,
    officeSlug: office?.slug ?? null,
    officeName: office?.shortName ?? null,
    reason: rule.reason ?? office?.visitReason ?? null,
    confidence: rule.confidence,
    needsLocation: navigationLikely,
    online: rule.online ?? false,
    clarification: rule.clarification ?? null,
    candidates,
  };
}

function ambiguityFromCandidates(candidates: OfficeMatch[]): string | null {
  if (candidates.length < 2) return null;
  const [first, second] = candidates;
  if (first.score < 1.5) return null;
  if (second.score <= 0) return null;
  // Treat near-ties between two different offices as ambiguous.
  if (first.score - second.score <= 0.8 && first.office.slug !== second.office.slug) {
    return `That could be handled by more than one office — ${first.office.shortName} or ${second.office.shortName}. Which one do you mean?`;
  }
  return null;
}

export function detectIntent(message: string, offices: Office[]): IntentResult {
  const normalized = normalizeText(message);
  const candidates = matchOffices(message, offices);
  const navigationPhrase = isNavigationPhrase(message);

  for (const rule of TOPIC_RULES) {
    if (rule.exclude?.some((pattern) => pattern.test(normalized))) continue;
    if (!rule.patterns.some((pattern) => pattern.test(normalized))) continue;
    return applyRule(rule, normalized, offices, candidates);
  }

  // No curated topic: fall back to directory scoring.
  const [best, second] = candidates;
  if (best && best.score >= 1.5) {
    const ambiguous = ambiguityFromCandidates(candidates);
    if (ambiguous) {
      return {
        kind: "clarify",
        navigationLikely: false,
        officeSlug: null,
        officeName: null,
        reason: null,
        confidence: 0.5,
        needsLocation: false,
        online: false,
        clarification: ambiguous,
        candidates,
      };
    }

    // A location request always wins. Otherwise treat policy/fact wording as
    // informational even when the matched office normally handles visits.
    const asksForInformation = INFORMATION_QUERY.test(normalized) && !navigationPhrase;
    const physical = navigationPhrase || (best.office.requiresVisit && !asksForInformation);
    return {
      kind: physical ? "navigate" : "informational",
      navigationLikely: physical,
      officeSlug: best.office.slug,
      officeName: best.office.shortName,
      reason: best.office.visitReason,
      confidence: Math.min(0.9, 0.5 + best.score / 10),
      needsLocation: physical,
      online: !physical && !best.office.requiresVisit,
      clarification: null,
      candidates,
    };
  }

  if (navigationPhrase && second && second.score > 0) {
    return {
      kind: "navigate",
      navigationLikely: true,
      officeSlug: second.office.slug,
      officeName: second.office.shortName,
      reason: second.office.visitReason,
      confidence: 0.5,
      needsLocation: true,
      online: false,
      clarification: null,
      candidates,
    };
  }

  return {
    kind: hasOnlineHint(message) ? "online" : "informational",
    navigationLikely: false,
    officeSlug: null,
    officeName: null,
    reason: null,
    confidence: 0.2,
    needsLocation: false,
    online: hasOnlineHint(message),
    clarification: null,
    candidates,
  };
}

/** Resolve a free-text place name (e.g. "Silver Jubilee Gate") to an office. */
export function resolveOfficeName(message: string, offices: Office[]): Office | null {
  const [best] = matchOffices(message, offices);
  return best && best.score >= 1.5 ? best.office : null;
}
