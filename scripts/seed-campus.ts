import { loadEnv } from "./env";

loadEnv();

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getSeedGraph, getSeedLandmarks, getSeedOffices } from "@/lib/campus/data";

const BATCH_SIZE = 200;

export async function runSeedCampus(): Promise<void> {
  const supabase = getSupabaseAdmin();
  const offices = getSeedOffices();
  const graph = getSeedGraph();
  const landmarks = getSeedLandmarks();

  console.log(`Seeding ${offices.length} offices, ${graph.nodes.length} nodes, ${graph.edges.length} edges.`);

  const officeRows = offices.map((office) => ({
    slug: office.slug,
    name: office.name,
    short_name: office.shortName,
    category: office.category,
    description: office.description,
    building: office.building,
    room: office.room,
    phone: office.phone,
    email: office.email,
    hours: office.hours,
    latitude: office.latitude,
    longitude: office.longitude,
    accuracy: office.accuracy,
    keywords: office.keywords,
    services: office.services,
    requires_visit: office.requiresVisit,
    visit_reason: office.visitReason,
    source_page: office.sourcePage,
    is_accessible: office.isAccessible,
  }));

  const { error: officeError } = await supabase
    .from("offices")
    .upsert(officeRows, { onConflict: "slug" });
  if (officeError) throw new Error(`Office upsert failed: ${officeError.message}`);

  // Edges reference nodes, so clear children first.
  const { error: edgeClearError } = await supabase
    .from("campus_edges")
    .delete()
    .neq("id", -1);
  if (edgeClearError) throw new Error(`Could not clear edges: ${edgeClearError.message}`);

  const { error: nodeClearError } = await supabase
    .from("campus_nodes")
    .delete()
    .neq("id", "__none__");
  if (nodeClearError) throw new Error(`Could not clear nodes: ${nodeClearError.message}`);

  const { error: buildingClearError } = await supabase
    .from("campus_buildings")
    .delete()
    .neq("name", "__none__");
  if (buildingClearError) throw new Error(`Could not clear buildings: ${buildingClearError.message}`);

  for (let start = 0; start < graph.nodes.length; start += BATCH_SIZE) {
    const rows = graph.nodes.slice(start, start + BATCH_SIZE).map((node) => ({
      id: node.id,
      name: node.name,
      latitude: node.latitude,
      longitude: node.longitude,
      kind: node.kind,
      office_slug: node.officeSlug,
    }));
    const { error } = await supabase.from("campus_nodes").insert(rows);
    if (error) throw new Error(`Node insert failed at ${start}: ${error.message}`);
  }
  console.log(`  inserted ${graph.nodes.length} nodes`);

  for (let start = 0; start < graph.edges.length; start += BATCH_SIZE) {
    const rows = graph.edges.slice(start, start + BATCH_SIZE).map((edge) => ({
      from_node: edge.fromNode,
      to_node: edge.toNode,
      distance_m: edge.distanceM,
      bidirectional: edge.bidirectional,
    }));
    const { error } = await supabase.from("campus_edges").insert(rows);
    if (error) throw new Error(`Edge insert failed at ${start}: ${error.message}`);
  }
  console.log(`  inserted ${graph.edges.length} edges`);

  if (landmarks.length > 0) {
    const buildingRows = landmarks.map((landmark) => ({
      name: landmark.name,
      short_name: landmark.name,
      category: landmark.kind,
      latitude: landmark.lat,
      longitude: landmark.lon,
      description: null,
      source: "OpenStreetMap",
    }));
    const { error } = await supabase.from("campus_buildings").insert(buildingRows);
    if (error) throw new Error(`Building insert failed: ${error.message}`);
    console.log(`  inserted ${buildingRows.length} buildings/landmarks`);
  }

  console.log("Campus seed complete.");
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/seed-campus.ts")) {
  runSeedCampus().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
