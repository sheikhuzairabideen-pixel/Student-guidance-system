import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getSeedGraph } from "@/lib/campus/data";
import type { CampusEdge, CampusGraph, CampusNode, NodeKind } from "@/lib/types";

interface NodeRow {
  id: string;
  name: string | null;
  latitude: number;
  longitude: number;
  kind: NodeKind;
  office_slug: string | null;
}

interface EdgeRow {
  id: number;
  from_node: string;
  to_node: string;
  distance_m: number;
  bidirectional: boolean;
}

const CACHE_MS = 5 * 60 * 1000;
let cache: { at: number; graph: CampusGraph } | null = null;

export async function getCampusGraph(): Promise<CampusGraph> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.graph;

  try {
    const supabase = getSupabaseAdmin();
    const [{ data: nodeRows, error: nodeError }, { data: edgeRows, error: edgeError }] =
      await Promise.all([
        supabase.from("campus_nodes").select("id,name,latitude,longitude,kind,office_slug"),
        supabase.from("campus_edges").select("id,from_node,to_node,distance_m,bidirectional"),
      ]);
    if (nodeError) throw nodeError;
    if (edgeError) throw edgeError;

    if (nodeRows && nodeRows.length > 0) {
      const nodes: CampusNode[] = (nodeRows as NodeRow[]).map((row) => ({
        id: row.id,
        name: row.name,
        latitude: row.latitude,
        longitude: row.longitude,
        kind: row.kind,
        officeSlug: row.office_slug,
      }));
      const edges: CampusEdge[] = (edgeRows as EdgeRow[]).map((row) => ({
        id: row.id,
        fromNode: row.from_node,
        toNode: row.to_node,
        distanceM: row.distance_m,
        bidirectional: row.bidirectional,
      }));
      const graph = { nodes, edges };
      cache = { at: Date.now(), graph };
      return graph;
    }
  } catch (error) {
    console.warn("[campus] falling back to bundled graph:", error instanceof Error ? error.message : error);
  }

  return getSeedGraph();
}

export function findOfficeNode(graph: CampusGraph, officeSlug: string): CampusNode | null {
  return graph.nodes.find((node) => node.officeSlug === officeSlug) ?? null;
}

export function snapToNode(
  graph: CampusGraph,
  point: { lat: number; lng: number },
  options: { excludeOffices?: boolean } = {},
): { node: CampusNode; distanceM: number } | null {
  let best: CampusNode | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const node of graph.nodes) {
    if (options.excludeOffices && node.kind === "office") continue;
    const dLat = ((node.latitude - point.lat) * Math.PI) / 180;
    const dLng = ((node.longitude - point.lng) * Math.PI) / 180;
    const lat1 = (point.lat * Math.PI) / 180;
    const lat2 = (node.latitude * Math.PI) / 180;
    const h =
      Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    const distance = 2 * 6_371_000 * Math.asin(Math.sqrt(h));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = node;
    }
  }

  return best ? { node: best, distanceM: bestDistance } : null;
}
