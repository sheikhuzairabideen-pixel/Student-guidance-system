import { AppShell } from "@/components/app-shell";
import { getSeedLandmarks, getStartingPoints } from "@/lib/campus/data";
import { getOffices } from "@/lib/offices";
import type { StartingPoint } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ office?: string }>;
}) {
  const params = await searchParams;
  const offices = await getOffices();
  const landmarks = getSeedLandmarks();
  const startingPoints: StartingPoint[] = getStartingPoints(offices, landmarks).map((point) => ({
    id: point.id,
    name: point.name,
    lat: point.lat,
    lng: point.lon,
    kind: point.kind,
  }));

  return (
    <AppShell
      offices={offices}
      startingPoints={startingPoints}
      initialOfficeSlug={params.office ?? null}
    />
  );
}
