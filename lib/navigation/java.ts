import { spawn } from "node:child_process";
import path from "node:path";
import { getEnv } from "@/lib/env";
import type { CampusGraph, CampusNode } from "@/lib/types";

export interface JavaDijkstraResult {
  distance: number;
  path: CampusNode[];
}

function javaEntryPath(): string {
  return path.join(process.cwd(), "java", "DijkstraRouter.java");
}

export function buildProtocol(
  graph: CampusGraph,
  startIndex: number,
  endIndex: number,
): string {
  const lines: string[] = [];
  lines.push(`NODES ${graph.nodes.length}`);
  graph.nodes.forEach((node, index) => {
    const name = node.name?.replace(/\s+/g, " ").trim() || "-";
    lines.push(`${index} ${node.latitude} ${node.longitude} ${name}`);
  });

  const indexById = new Map<string, number>();
  graph.nodes.forEach((node, index) => indexById.set(node.id, index));

  const edges = graph.edges.filter(
    (edge) => indexById.has(edge.fromNode) && indexById.has(edge.toNode),
  );
  lines.push(`EDGES ${edges.length}`);
  for (const edge of edges) {
    const from = indexById.get(edge.fromNode)!;
    const to = indexById.get(edge.toNode)!;
    lines.push(`${from} ${to} ${edge.distanceM} ${edge.bidirectional ? 1 : 0}`);
  }
  lines.push(`START ${startIndex}`);
  lines.push(`END ${endIndex}`);
  return `${lines.join("\n")}\n`;
}

/**
 * Run the standalone Java Dijkstra module for the given graph endpoints.
 * Returns null if Java is missing, times out, or returns an unusable path.
 */
export function runJavaDijkstra(
  graph: CampusGraph,
  startId: string,
  endId: string,
  timeoutMs?: number,
): Promise<JavaDijkstraResult | null> {
  const env = getEnv();
  const indexById = new Map<string, number>();
  graph.nodes.forEach((node, index) => indexById.set(node.id, index));
  const startIndex = indexById.get(startId);
  const endIndex = indexById.get(endId);
  if (startIndex === undefined || endIndex === undefined) {
    return Promise.resolve(null);
  }

  const protocol = buildProtocol(graph, startIndex, endIndex);
  const limit = timeoutMs ?? env.JAVA_TIMEOUT_MS;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: JavaDijkstraResult | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let child;
    try {
      child = spawn(env.JAVA_BIN, [javaEntryPath()], {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
    } catch {
      finish(null);
      return;
    }

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      finish(null);
    }, limit);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", () => {
      clearTimeout(timer);
      finish(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        if (stderr.trim()) {
          console.warn("[route] java router failed:", stderr.trim().slice(0, 300));
        }
        finish(null);
        return;
      }
      try {
        const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop();
        if (!line) {
          finish(null);
          return;
        }
        const parsed = JSON.parse(line) as {
          distance?: number;
          path?: unknown;
          error?: string;
        };
        if (parsed.error || typeof parsed.distance !== "number" || !Array.isArray(parsed.path)) {
          finish(null);
          return;
        }
        const indices = parsed.path
          .map((entry) =>
            typeof entry === "number" ? entry : Number((entry as { index?: number })?.index),
          )
          .filter((value) => Number.isInteger(value) && value >= 0);
        if (indices.length < 2) {
          finish(null);
          return;
        }
        const nodes = indices
          .map((index) => graph.nodes[index])
          .filter((node): node is CampusNode => Boolean(node));
        if (nodes.length !== indices.length) {
          finish(null);
          return;
        }
        finish({ distance: parsed.distance, path: nodes });
      } catch {
        finish(null);
      }
    });

    child.stdin.write(protocol);
    child.stdin.end();
  });
}
