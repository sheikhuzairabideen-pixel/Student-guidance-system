import { z } from "zod";
import { fail, handleError, ok } from "@/lib/api-response";
import { buildRouteToOffice } from "@/lib/navigation/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const routeSchema = z.object({
  origin: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    label: z.string().trim().max(120).optional(),
  }),
  destinationOfficeSlug: z.string().trim().min(1).max(120),
});

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail("INVALID_JSON", "The request body must be valid JSON.", 400);
    }

    const parsed = routeSchema.safeParse(body);
    if (!parsed.success) {
      return fail("INVALID_REQUEST", parsed.error.issues[0]?.message ?? "Invalid route request.", 422);
    }

    const route = await buildRouteToOffice({
      origin: parsed.data.origin,
      destinationOfficeSlug: parsed.data.destinationOfficeSlug,
    });

    if (!route) {
      return fail(
        "ROUTE_NOT_FOUND",
        "I couldn't build a walking route to that destination. Check the starting point or choose a different office.",
        404,
      );
    }

    return ok(route);
  } catch (error) {
    return handleError(error);
  }
}
