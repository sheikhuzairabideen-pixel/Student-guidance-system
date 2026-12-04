import { handleError, ok } from "@/lib/api-response";
import { getCampusGraph } from "@/lib/campus/repository";
import { getSeedLandmarks, getStartingPoints } from "@/lib/campus/data";
import { getOffices } from "@/lib/offices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [offices, graph] = await Promise.all([getOffices(), getCampusGraph()]);
    const landmarks = getSeedLandmarks();
    return ok({
      offices,
      graph,
      landmarks,
      startingPoints: getStartingPoints(offices, landmarks),
    });
  } catch (error) {
    return handleError(error);
  }
}
