import { handleError, ok } from "@/lib/api-response";
import { getOffices } from "@/lib/offices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const offices = await getOffices();
    return ok({ offices, count: offices.length });
  } catch (error) {
    return handleError(error);
  }
}
