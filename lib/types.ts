export type OfficeCategory = "administrative" | "academic" | "service" | "facility";

export interface Office {
  id?: string;
  slug: string;
  name: string;
  shortName: string;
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
  requiresVisit: boolean;
  visitReason: string | null;
  sourcePage: number | null;
  isAccessible: boolean;
}

export type NodeKind = "junction" | "entrance" | "landmark" | "office" | "building";

export interface CampusNode {
  id: string;
  name: string | null;
  latitude: number;
  longitude: number;
  kind: NodeKind;
  officeSlug: string | null;
}

export interface CampusEdge {
  id: number;
  fromNode: string;
  toNode: string;
  distanceM: number;
  bidirectional: boolean;
}

export interface CampusGraph {
  nodes: CampusNode[];
  edges: CampusEdge[];
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface StartingPoint extends LatLng {
  id: string;
  name: string;
  kind: string;
}

export interface RoutePoint extends LatLng {
  name: string | null;
}

export interface RouteInstruction {
  text: string;
  distanceM: number;
}

export interface RouteResult {
  distanceM: number;
  durationMin: number;
  path: RoutePoint[];
  steps: RouteInstruction[];
  engine: "java" | "typescript-fallback";
  origin: RoutePoint & { label: string };
  destination: RoutePoint & { label: string };
}

export interface Citation {
  page: number;
  pageEnd: number;
  section: string | null;
  excerpt: string;
  score: number;
}

export interface NavigationDecision {
  required: boolean;
  officeSlug: string | null;
  officeName: string | null;
  reason: string | null;
  confidence: number;
  needsLocation: boolean;
  online: boolean;
  clarification: string | null;
  route?: RouteResult;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  message: string;
  history: ChatMessage[];
  location?: { lat: number; lng: number; label?: string } | null;
}

export interface ChatResponse {
  answer: string;
  citations: Citation[];
  navigation: NavigationDecision | null;
  followUps: string[];
  mode: "llm" | "extractive";
  requestId: string;
  retrievedCount: number;
}

export interface RetrievedChunk {
  id: string;
  pageStart: number;
  pageEnd: number;
  section: string | null;
  content: string;
  score: number;
  vectorScore: number;
  textScore: number;
}

export interface ApiError {
  code: string;
  message: string;
}

export type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: ApiError };
