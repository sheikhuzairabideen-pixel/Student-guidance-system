import { NextResponse } from "next/server";
import { getEnv, getSupabaseConfig } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, { ok: boolean; detail: string }> = {};

  try {
    getEnv();
    checks.env = { ok: true, detail: "Environment variables parsed." };
  } catch (error) {
    checks.env = {
      ok: false,
      detail: error instanceof Error ? error.message : "Invalid environment.",
    };
  }

  try {
    getSupabaseConfig();
    const supabase = getSupabaseAdmin();
    const [offices, chunks] = await Promise.all([
      supabase.from("offices").select("slug", { count: "exact", head: true }),
      supabase.from("handbook_chunks").select("id", { count: "exact", head: true }),
    ]);
    const officeError = offices.error?.message;
    const chunkError = chunks.error?.message;
    checks.database = {
      ok: !officeError && !chunkError,
      detail:
        officeError || chunkError
          ? officeError ?? chunkError ?? "Database query failed."
          : `${offices.count ?? 0} offices, ${chunks.count ?? 0} handbook chunks.`,
    };
  } catch (error) {
    checks.database = {
      ok: false,
      detail: error instanceof Error ? error.message : "Database unavailable.",
    };
  }

  const healthy = Object.values(checks).every((check) => check.ok);
  return NextResponse.json(
    {
      ok: healthy,
      service: "ku-compass",
      checkedAt: new Date().toISOString(),
      checks,
    },
    { status: healthy ? 200 : 503 },
  );
}
