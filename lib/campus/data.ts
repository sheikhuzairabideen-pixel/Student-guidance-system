import officesData from "@/data/offices.json";
import graphData from "@/data/campus-graph.json";
import type { CampusEdge, CampusGraph, CampusNode, Office } from "@/lib/types";

export interface Landmark {
  id: string;
  name: string;
  lat: number;
  lon: number;
  kind: string;
}

/** Offices bundled with the app. Used for the directory/map shell and as a fallback. */
export function getSeedOffices(): Office[] {
  return (officesData as Office[]).map((office) => ({ ...office }));
}

export function getSeedLandmarks(): Landmark[] {
  const landmarks = (graphData as { landmarks: Array<{ id: string; name: string; lat: number; lon: number; kind: string }> }).landmarks;
  const seen = new Set<string>();
  return landmarks
    .filter((landmark) => {
      if (seen.has(landmark.id)) return false;
      seen.add(landmark.id);
      return true;
    })
    .map((landmark) => ({ ...landmark }));
}

export function getSeedGraph(): CampusGraph {
  const graph = graphData as {
    nodes: Array<{ id: string; name: string | null; lat: number; lon: number; kind: string; officeSlug?: string | null }>;
    edges: Array<{ from: string; to: string; distance: number }>;
  };
  const nodes: CampusNode[] = graph.nodes.map((node) => ({
    id: node.id,
    name: node.name,
    latitude: node.lat,
    longitude: node.lon,
    kind: (node.kind as CampusNode["kind"]) ?? "junction",
    officeSlug: node.officeSlug ?? null,
  }));
  const edges: CampusEdge[] = graph.edges.map((edge, index) => ({
    id: index + 1,
    fromNode: edge.from,
    toNode: edge.to,
    distanceM: edge.distance,
    bidirectional: true,
  }));
  return { nodes, edges };
}

/** Landmarks worth offering as manual starting points. */
export function getStartingPoints(offices: Office[], landmarks: Landmark[]): Landmark[] {
  const points: Landmark[] = [
    { id: "gate-silver-jubilee", name: "Silver Jubilee Gate (Main Entrance)", lat: 24.931111, lon: 67.118333, kind: "entrance" },
    { id: "landmark-arts-lobby", name: "Arts Lobby", lat: 24.9377814, lon: 67.1200725, kind: "landmark" },
    { id: "landmark-library", name: "Dr. Mahmud Husain Library", lat: 24.9394117, lon: 67.1207676, kind: "landmark" },
    { id: "landmark-ubit", name: "UBIT / Computer Science", lat: 24.9456162, lon: 67.1154110, kind: "landmark" },
    { id: "landmark-admin", name: "Administration Block", lat: 24.9384159, lon: 67.1200377, kind: "landmark" },
    { id: "landmark-shuttle", name: "University Shuttle Depot", lat: 24.9415924, lon: 67.1182217, kind: "landmark" },
    { id: "landmark-hostel", name: "Aiwan-e-Liaquat Girls Hostel", lat: 24.9401012, lon: 67.1186277, kind: "landmark" },
    { id: "landmark-gym", name: "Gymnasium", lat: 24.9377913, lon: 67.1180447, kind: "landmark" },
    { id: "landmark-pharmacy", name: "Faculty of Pharmacy", lat: 24.9407753, lon: 67.1177609, kind: "landmark" },
    { id: "landmark-visual-arts", name: "Department of Visual Studies", lat: 24.9373786, lon: 67.1165711, kind: "landmark" },
  ];
  const seen = new Set(points.map((p) => p.name.toLowerCase()));
  for (const landmark of landmarks) {
    if (seen.has(landmark.name.toLowerCase())) continue;
    seen.add(landmark.name.toLowerCase());
    points.push(landmark);
  }
  for (const office of offices) {
    if (seen.has(office.shortName.toLowerCase())) continue;
    seen.add(office.shortName.toLowerCase());
    points.push({
      id: `office-start-${office.slug}`,
      name: office.shortName,
      lat: office.latitude,
      lon: office.longitude,
      kind: "office",
    });
  }
  return points;
}
