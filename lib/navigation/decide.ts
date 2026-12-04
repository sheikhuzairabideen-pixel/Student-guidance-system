import "server-only";
import type { IntentResult } from "@/lib/ai/intent";
import { buildRouteToOffice } from "@/lib/navigation/route";
import type { NavigationDecision, Office } from "@/lib/types";

export interface LlmNavigationSignal {
  needsVisit: boolean | null;
  officeSlug: string | null;
  visitReason: string | null;
  confidence: number | null;
  clarification: string | null;
  online?: boolean;
}

export interface DecideNavigationInput {
  intent: IntentResult;
  llm: LlmNavigationSignal | null;
  offices: Office[];
  location?: { lat: number; lng: number; label?: string | null } | null;
}

function validOffice(slug: string | null | undefined, offices: Office[]): Office | null {
  if (!slug) return null;
  return offices.find((office) => office.slug === slug) ?? null;
}

/**
 * Merge the deterministic intent with the LLM's structured judgement and, when
 * a visit is required, build the walking route.
 *
 * Deterministic rules win on high-confidence physical tasks (lost ID, vehicle
 * pass, library card, semester forms) so the app still behaves correctly when
 * the LLM is unavailable or returns something unsafe.
 */
export async function decideNavigation(
  input: DecideNavigationInput,
): Promise<NavigationDecision | null> {
  const { intent, llm, offices, location } = input;
  const llmOffice = validOffice(llm?.officeSlug, offices);
  const intentOffice = validOffice(intent.officeSlug, offices);

  // Deterministic high-confidence topic should not be overridden by the model.
  const intentIsAuthoritative =
    intent.confidence >= 0.8 && (intent.kind === "navigate" || intent.kind === "online");

  let office: Office | null = null;
  if (intentIsAuthoritative && intentOffice) {
    office = intentOffice;
  } else if (intentOffice && (intent.kind === "navigate" || intent.kind === "online")) {
    office = intentOffice;
  } else if (llmOffice) {
    office = llmOffice;
  } else if (intentOffice) {
    office = intentOffice;
  }

  const online =
    intent.online ||
    llm?.online === true ||
    (office ? !office.requiresVisit && intent.kind !== "navigate" : false);

  const clarification = intent.clarification ?? llm?.clarification ?? null;

  // Nothing recognisable: no navigation object at all.
  if (!office && !clarification && !llm?.needsVisit && !intent.navigationLikely && !online) {
    return null;
  }

  let required = false;
  if (!online && !clarification && office) {
    if (intent.kind === "navigate" && intent.navigationLikely) {
      required = true;
    } else if (intentIsAuthoritative && intent.officeSlug) {
      required = office.requiresVisit;
    } else if (llm?.needsVisit === true) {
      required = office.requiresVisit;
    } else if (llm?.needsVisit === false) {
      required = false;
    } else {
      required = office.requiresVisit && intent.navigationLikely;
    }
  }

  // If the model says "visit" but chose an online-only office, do not map it.
  if (required && office && !office.requiresVisit) {
    required = false;
  }

  if (!required && !office && !clarification && !online) {
    return null;
  }

  const needsLocation = required && !location;
  const reason =
    (online ? intent.reason : null) ??
    office?.visitReason ??
    intent.reason ??
    llm?.visitReason ??
    null;

  let confidence = Math.max(intent.confidence, llm?.confidence ?? 0);
  if (intentOffice && llmOffice && intentOffice.slug === llmOffice.slug) confidence += 0.05;
  if (intentOffice && llmOffice && intentOffice.slug !== llmOffice.slug) confidence -= 0.15;
  confidence = Math.max(0.1, Math.min(0.99, Math.round(confidence * 100) / 100));

  const decision: NavigationDecision = {
    required,
    officeSlug: office?.slug ?? null,
    officeName: office?.shortName ?? null,
    reason,
    confidence,
    needsLocation,
    online: online && !required,
    clarification,
  };

  if (required && office && location) {
    try {
      const route = await buildRouteToOffice({
        origin: { lat: location.lat, lng: location.lng, label: location.label ?? null },
        destinationOfficeSlug: office.slug,
      });
      if (route) {
        decision.route = route;
      } else {
        decision.confidence = Math.max(0.3, decision.confidence - 0.2);
      }
    } catch (error) {
      console.warn(
        "[navigation] route build failed:",
        error instanceof Error ? error.message : error,
      );
      decision.confidence = Math.max(0.3, decision.confidence - 0.2);
    }
  }

  return decision;
}
