import { loadEnv } from "./env";

loadEnv();

import { getSeedGraph } from "@/lib/campus/data";
import { runDijkstra } from "@/lib/navigation/dijkstra";
import { runJavaDijkstra } from "@/lib/navigation/java";

const ROUTES: Array<{ from: string; to: string }> = [
  { from: "landmark-gate-silver-jubilee", to: "office-students-advisor" },
  { from: "landmark-gate-silver-jubilee", to: "office-library" },
  { from: "landmark-gate-silver-jubilee", to: "office-cs-department" },
  { from: "landmark-gate-silver-jubilee", to: "office-campus-security" },
  { from: "landmark-library", to: "landmark-ubit" },
  { from: "office-students-advisor", to: "office-semester-examination-cell" },
];

async function main(): Promise<void> {
  const graph = getSeedGraph();
  console.log(`Graph: ${graph.nodes.length} nodes, ${graph.edges.length} edges\n`);

  let failures = 0;
  for (const route of ROUTES) {
    const ts = runDijkstra(graph, route.from, route.to);
    const java = await runJavaDijkstra(graph, route.from, route.to);

    if (!ts) {
      failures++;
      console.log(`✗ ${route.from} → ${route.to}: no TypeScript path`);
      continue;
    }

    const javaDistance = java ? `${java.distance.toFixed(1)} m` : "unavailable";
    const agree = java ? Math.abs(java.distance - ts.distanceM) < 1 : null;
    console.log(
      `${java ? "✓" : "•"} ${route.from} → ${route.to}\n` +
        `   typescript: ${ts.distanceM.toFixed(1)} m (${ts.path.length} nodes)\n` +
        `   java:       ${javaDistance}${agree === null ? "" : agree ? " (match)" : " (MISMATCH)"}`,
    );
    if (agree === false) failures++;
  }

  if (failures > 0) {
    console.error(`\n${failures} route check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll route checks passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
