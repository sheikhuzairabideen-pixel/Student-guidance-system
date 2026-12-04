import type { Citation, NavigationDecision } from "@/lib/types";

export interface LocationPoint {
  lat: number;
  lng: number;
  label: string;
}

export interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  navigation?: NavigationDecision | null;
  mode?: "llm" | "extractive";
  followUps?: string[];
}

export function createEntryId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `entry_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
