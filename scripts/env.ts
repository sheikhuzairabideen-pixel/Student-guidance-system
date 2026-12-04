import { config } from "dotenv";

let loaded = false;

/** Load .env.local first, then any .env defaults. Safe to call repeatedly. */
export function loadEnv(): void {
  if (loaded) return;
  loaded = true;
  config({ path: ".env.local" });
  config();
}
