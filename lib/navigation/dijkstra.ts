import type { CampusEdge, CampusGraph, CampusNode } from "@/lib/types";

export interface DijkstraResult {
  distanceM: number;
  visited: number;
  path: CampusNode[];
}

interface HeapEntry {
  distance: number;
  node: number;
}

/**
 * Binary min-heap keyed by distance. Kept local so the router has no runtime
 * dependencies beyond the graph itself.
 */
class MinHeap {
  private items: HeapEntry[] = [];

  get size(): number {
    return this.items.length;
  }

  push(entry: HeapEntry): void {
    this.items.push(entry);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.items[parent].distance <= this.items[index].distance) break;
      [this.items[parent], this.items[index]] = [this.items[index], this.items[parent]];
      index = parent;
    }
  }

  pop(): HeapEntry | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.items.length && this.items[left].distance < this.items[smallest].distance) {
          smallest = left;
        }
        if (right < this.items.length && this.items[right].distance < this.items[smallest].distance) {
          smallest = right;
        }
        if (smallest === index) break;
        [this.items[smallest], this.items[index]] = [this.items[index], this.items[smallest]];
        index = smallest;
      }
    }
    return top;
  }
}

export function buildAdjacency(
  graph: CampusGraph,
  nodes: CampusNode[] = graph.nodes,
): Array<Array<{ to: number; weight: number }>> {
  const indexById = new Map<string, number>();
  nodes.forEach((node, index) => indexById.set(node.id, index));

  const adjacency: Array<Array<{ to: number; weight: number }>> = nodes.map(() => []);
  for (const edge of graph.edges) {
    const from = indexById.get(edge.fromNode);
    const to = indexById.get(edge.toNode);
    if (from === undefined || to === undefined || from === to) continue;
    if (!Number.isFinite(edge.distanceM) || edge.distanceM <= 0) continue;
    adjacency[from].push({ to, weight: edge.distanceM });
    if (edge.bidirectional) adjacency[to].push({ to: from, weight: edge.distanceM });
  }
  return adjacency;
}

/**
 * Dijkstra shortest path over the campus walking graph.
 * Time complexity: O((V + E) log V). Space complexity: O(V + E).
 */
export function runDijkstra(graph: CampusGraph, startId: string, endId: string): DijkstraResult | null {
  const nodes = graph.nodes;
  const indexById = new Map<string, number>();
  nodes.forEach((node, index) => indexById.set(node.id, index));

  const start = indexById.get(startId);
  const end = indexById.get(endId);
  if (start === undefined || end === undefined) return null;

  const adjacency = buildAdjacency(graph, nodes);
  const distance = new Array<number>(nodes.length).fill(Number.POSITIVE_INFINITY);
  const previous = new Array<number>(nodes.length).fill(-1);
  const settled = new Array<boolean>(nodes.length).fill(false);
  distance[start] = 0;

  const heap = new MinHeap();
  heap.push({ distance: 0, node: start });
  let visited = 0;

  while (heap.size > 0) {
    const current = heap.pop()!;
    if (settled[current.node]) continue;
    settled[current.node] = true;
    visited++;
    if (current.node === end) break;

    for (const edge of adjacency[current.node]) {
      if (settled[edge.to]) continue;
      const candidate = current.distance + edge.weight;
      if (candidate < distance[edge.to]) {
        distance[edge.to] = candidate;
        previous[edge.to] = current.node;
        heap.push({ distance: candidate, node: edge.to });
      }
    }
  }

  if (!Number.isFinite(distance[end])) return null;

  const path: CampusNode[] = [];
  for (let at = end; at !== -1; at = previous[at]) {
    path.push(nodes[at]);
    if (at === start) break;
  }
  if (path[path.length - 1]?.id !== startId) return null;
  path.reverse();

  return { distanceM: Math.round(distance[end] * 10) / 10, visited, path };
}

/** Convenience wrapper used by scripts and diagnostics. */
export function shortestPath(graph: CampusGraph, startId: string, endId: string): DijkstraResult | null {
  return runDijkstra(graph, startId, endId);
}

export type { CampusEdge, CampusGraph, CampusNode };
