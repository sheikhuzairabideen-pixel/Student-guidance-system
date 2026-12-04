import { loadEnv } from "./env";

loadEnv();

import { runSeedCampus } from "./seed-campus";
import { runIngest } from "./ingest-handbook";

async function main(): Promise<void> {
  await runSeedCampus();
  await runIngest();
  console.log("\nAll seed data loaded.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
