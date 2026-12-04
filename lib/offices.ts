import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getSeedOffices } from "@/lib/campus/data";
import type { Office, OfficeCategory } from "@/lib/types";

interface OfficeRow {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  category: OfficeCategory;
  description: string;
  building: string | null;
  room: string | null;
  phone: string | null;
  email: string | null;
  hours: string | null;
  latitude: number;
  longitude: number;
  accuracy: "mapped" | "approximate";
  keywords: string[];
  services: string[];
  requires_visit: boolean;
  visit_reason: string | null;
  source_page: number | null;
  is_accessible: boolean;
}

const CACHE_MS = 5 * 60 * 1000;
let cache: { at: number; offices: Office[] } | null = null;

export function mapOfficeRow(row: OfficeRow): Office {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.short_name,
    category: row.category,
    description: row.description,
    building: row.building,
    room: row.room,
    phone: row.phone,
    email: row.email,
    hours: row.hours,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracy: row.accuracy,
    keywords: row.keywords ?? [],
    services: row.services ?? [],
    requiresVisit: row.requires_visit,
    visitReason: row.visit_reason,
    sourcePage: row.source_page,
    isAccessible: row.is_accessible,
  };
}

export async function getOffices(): Promise<Office[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.offices;

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("offices")
      .select("*")
      .order("category")
      .order("name");
    if (error) throw error;
    if (data && data.length > 0) {
      const offices = (data as OfficeRow[]).map(mapOfficeRow);
      cache = { at: Date.now(), offices };
      return offices;
    }
  } catch (error) {
    console.warn("[offices] falling back to bundled directory:", error instanceof Error ? error.message : error);
  }

  return getSeedOffices();
}

export async function getOfficeBySlug(slug: string): Promise<Office | null> {
  const offices = await getOffices();
  return offices.find((office) => office.slug === slug) ?? null;
}
