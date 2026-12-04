import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/env";

let client: SupabaseClient | null = null;

/**
 * Service-role Supabase client. Safe to import from Node scripts; app code
 * should import `lib/supabase/server.ts` instead so the server-only guard is
 * applied.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!client) {
    const { url, serviceRoleKey } = getSupabaseConfig();
    client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { schema: "public" },
      global: { headers: { "X-Client-Info": "ku-compass-server" } },
    });
  }
  return client;
}
