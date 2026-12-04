import "server-only";
import { getCampusGraph, findOfficeNode, snapToNode } from "@/lib/campus/repository";
import { getOfficeBySlug } from "@/lib/offices";
import { getEnv } from "@/lib/env";
import { runDijkstra } from "@/lib/navigation/dijkstra";
import { runJavaDijkstra } from "@/lib/navigation/java";
import { haversineMeters } from "@/lib/utils";
import type { CampusGraph, CampusNode, RouteInstruction, RoutePoint, RouteResult } from "@/lib/types";

export interface BuildRouteInput {
  origin: { lat: number; lng: number; label?: string | null };
  destinationOfficeSlug: string;
}

function bearing(a: CampusNode, b: CampusNode): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function compass(bearingDeg: number): string {
  const points = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  return points[Math.round(bearingDeg / 45) % 8];
}

function turn(previous: number, current: number): "straight" | "left" | "right" | "uturn" {
  const delta = ((current - previous + 540) % 360) - 180;
  if (Math.abs(delta) < 25) return "straight";
  if (Math.abs(delta) > 150) return "uturn";
  return delta > 0 ? "right" : "left";
}

function buildSteps(
  pathNodes: CampusNode[],
  originLabel: string,
  destinationLabel: string,
): RouteInstruction[] {
  if (pathNodes.length < 2) {
    return [{ text: `You are already at ${destinationLabel}.`, distanceM: 0 }];
  }

  const steps: RouteInstruction[] = [];
  let groupType: string | null = null;
  let groupDistance = 0;
  let groupText = "";
  let previousBearing: number | null = null;

  for (let i = 1; i < pathNodes.length; i++) {
    const from = pathNodes[i - 1];
    const to = pathNodes[i];
    const distance = haversineMeters(
      { lat: from.latitude, lng: from.longitude },
      { lat: to.latitude, lng: to.longitude },
    );
    const currentBearing = bearing(from, to);

    let type: string;
    let text: string;
    if (previousBearing === null) {
      type = "start";
      text = `Head ${compass(currentBearing)} from ${originLabel}`;
    } else {
      const direction = turn(previousBearing, currentBearing);
      type = direction;
      if (direction === "straight") {
        text = "Continue straight";
      } else if (direction === "uturn") {
        text = "Turn back";
      } else {
        text = `Turn ${direction}`;
        if (to.name) text += ` near ${to.name}`;
      }
    }

    if (type === groupType && type === "straight") {
      groupDistance += distance;
    } else {
      if (groupText && groupDistance > 0) {
        steps.push({ text: groupText, distanceM: Math.round(groupDistance) });
      }
      groupType = type;
      groupText = text;
      groupDistance = distance;
    }

    previousBearing = currentBearing;
  }

  if (groupText && groupDistance > 0) {
    steps.push({ text: groupText, distanceM: Math.round(groupDistance) });
  }
  steps.push({ text: `Arrive at ${destinationLabel}`, distanceM: 0 });

  // Drop empty groups and merge identical consecutive instructions.
  const merged: RouteInstruction[] = [];
  for (const step of steps) {
    if (step.distanceM <= 0 && step.text.startsWith("Continue")) continue;
    const last = merged[merged.length - 1];
    if (last && last.text === step.text) {
      last.distanceM += step.distanceM;
    } else {
      merged.push({ ...step });
    }
  }
  return merged;
}

function toPoints(nodes: CampusNode[]): RoutePoint[] {
  return nodes.map((node) => ({
    lat: node.latitude,
    lng: node.longitude,
    name: node.name ?? null,
  }));
}

/**
 * Build a walking route from an arbitrary origin to a curated office.
 * The Java module is the primary engine; the TypeScript implementation is a
 * transparent fallback so the UI still works without a JDK.
 */
export async function buildRouteToOffice(input: BuildRouteInput): Promise<RouteResult | null> {
  const office = await getOfficeBySlug(input.destinationOfficeSlug);
  if (!office) return null;

  const graph = await getCampusGraph();
  if (graph.nodes.length === 0) return null;

  const destinationNode =
    findOfficeNode(graph, office.slug) ??
    snapToNode(graph, { lat: office.latitude, lng: office.longitude })?.node ??
    null;
  if (!destinationNode) return null;

  const snapped = snapToNode(graph, { lat: input.origin.lat, lng: input.origin.lng });
  if (!snapped) return null;
  const originNode = snapped.node;

  const originLabel = input.origin.label?.trim() || originNode.name || "your current location";
  const destinationLabel = office.shortName;

  if (originNode.id === destinationNode.id) {
    return {
      distanceM: 0,
      durationMin: 0,
      path: toPoints([originNode]),
      steps: [{ text: `You are already at ${office.shortName}.`, distanceM: 0 }],
      engine: "typescript-fallback",
      origin: { ...toPoints([originNode])[0], label: originLabel },
      destination: {
        lat: destinationNode.latitude,
        lng: destinationNode.longitude,
        name: destinationNode.name,
        label: destinationLabel,
      },
    };
  }

  const env = getEnv();
  const javaResult = await runJavaDijkstra(graph, originNode.id, destinationNode.id);

  let pathNodes: CampusNode[];
  let distance: number;
  let engine: RouteResult["engine"];

  if (javaResult && javaResult.path[0]?.id === originNode.id) {
    pathNodes = javaResult.path;
    distance = javaResult.distance;
    engine = "java";
  } else {
    const fallback = runDijkstra(graph, originNode.id, destinationNode.id);
    if (!fallback) return null;
    pathNodes = fallback.path;
    distance = fallback.distanceM;
    engine = "typescript-fallback";
  }

  const durationMin = Math.max(1, Math.round(distance / (env.ROUTE_SPEED_MPS * 60)));
  const pathPoints = toPoints(pathNodes);

  return {
    distanceM: Math.round(distance),
    durationMin,
    path: pathPoints,
    steps: buildSteps(pathNodes, originLabel, destinationLabel),
    engine,
    origin: { ...pathPoints[0], label: originLabel },
    destination: {
      lat: destinationNode.latitude,
      lng: destinationNode.longitude,
      name: destinationNode.name,
      label: destinationLabel,
    },
  };
}

/** Exposed for diagnostics and the route test script. */
export async function getGraphForRoute(): Promise<CampusGraph> {
  return getCampusGraph();
}
