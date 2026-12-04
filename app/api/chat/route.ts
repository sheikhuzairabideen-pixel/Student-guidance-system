import { z } from "zod";
import { fail, handleError, ok, requestId } from "@/lib/api-response";
import { detectIntent } from "@/lib/ai/intent";
import { generateGroundedAnswer } from "@/lib/rag/answer";
import { retrieveHandbook } from "@/lib/rag/retrieve";
import { getOffices } from "@/lib/offices";
import { decideNavigation } from "@/lib/navigation/decide";
import type { ChatResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().max(120).optional(),
});

const chatSchema = z.object({
  message: z.string().trim().min(1, "Please type a question.").max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      }),
    )
    .max(20)
    .optional()
    .default([]),
  location: locationSchema.nullable().optional(),
});

export async function POST(request: Request) {
  const id = requestId();
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail("INVALID_JSON", "The request body must be valid JSON.", 400);
    }

    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return fail("INVALID_REQUEST", parsed.error.issues[0]?.message ?? "Invalid request.", 422);
    }

    const { message, history, location } = parsed.data;
    const offices = await getOffices();
    const intent = detectIntent(message, offices);

    // For procedural questions, favour the handbook page curated for the
    // matched office so the citation lands on the section that defines the
    // procedure (e.g. p.25 for verification) rather than a similar-sounding page.
    const intentOffice = intent.officeSlug
      ? offices.find((office) => office.slug === intent.officeSlug)
      : null;
    const preferredPages =
      intentOffice?.sourcePage && (intent.kind === "navigate" || intent.kind === "online")
        ? [intentOffice.sourcePage]
        : [];

    const chunks = await retrieveHandbook(message, 6, preferredPages);
    const grounded = await generateGroundedAnswer({
      message,
      history,
      chunks,
      offices,
      intent,
    });

    const navigation = await decideNavigation({
      intent,
      llm: grounded.llm,
      offices,
      location: location ?? null,
    });

    let answer = grounded.answer;
    let followUps = grounded.followUps;

    if (navigation?.required && navigation.needsLocation) {
      if (!/where are you|your location|tell me where/i.test(answer)) {
        answer = `${answer} Tell me where you are on campus (for example, Silver Jubilee Gate) and I'll draw the walking route.`;
      }
      followUps = [
        "I'm at Silver Jubilee Gate",
        "I'm at the Library",
        "I'm at Arts Lobby",
      ];
    } else if (navigation?.required && navigation.route) {
      followUps = ["Show me the turn-by-turn steps", ...followUps].slice(0, 3);
    } else if (navigation?.online) {
      const note =
        "No campus visit is needed for this — it is handled online or by email.";
      if (!/no campus visit|online|email/i.test(answer)) {
        answer = `${answer} ${note}`;
      }
    }

    const response: ChatResponse = {
      answer,
      citations: grounded.citations,
      navigation,
      followUps: Array.from(new Set(followUps)).slice(0, 3),
      mode: grounded.mode,
      requestId: id,
      retrievedCount: chunks.length,
    };

    return ok(response);
  } catch (error) {
    return handleError(error);
  }
}
