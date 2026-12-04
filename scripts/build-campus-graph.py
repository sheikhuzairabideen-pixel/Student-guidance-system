"""
Build the University of Karachi walking graph from OpenStreetMap data.

Input : data/source/osm_ku.xml  (OSM API 0.6 map response)
Output: data/campus-graph.json  (nodes, edges, offices/landmarks)

The graph is intentionally limited to the main campus core and keeps only the
largest connected component that contains the Administration Block. Offices
that are not on a mapped path are attached to the nearest path node with a
short access edge.

Run: python scripts/build-campus-graph.py
"""

from __future__ import annotations

import json
import math
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OSM = ROOT / "data" / "source" / "osm_ku.xml"
OUT = ROOT / "data" / "campus-graph.json"

# Main campus core + a small buffer. Keeps out the surrounding city grid.
MIN_LAT, MAX_LAT = 24.9280, 24.9490
MIN_LON, MAX_LON = 67.1100, 67.1290

WALKABLE = {
    "footway", "path", "pedestrian", "steps", "living_street", "service",
    "residential", "unclassified", "tertiary", "secondary", "primary",
    "track", "cycleway", "road", "crossing", "corridor",
}

# Curated destinations. Coordinates are from OSM where mapped; otherwise they
# are approximate positions inside the correct building complex.
OFFICES = [
    {
        "slug": "students-advisor",
        "name": "Office of the Students' Advisor (OSA)",
        "shortName": "Students' Advisor",
        "category": "administrative",
        "building": "New Administration Building",
        "room": "Ground Floor",
        "lat": 24.93845,
        "lon": 67.12010,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 9,
    },
    {
        "slug": "foreign-students-advisor",
        "name": "Office of the International / Foreign Students' Advisor",
        "shortName": "Foreign Students' Advisor",
        "category": "administrative",
        "building": "New Administration Building",
        "room": "Ground Floor",
        "lat": 24.93830,
        "lon": 67.12028,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 13,
    },
    {
        "slug": "sfao",
        "name": "Students Financial Aid Office (SFAO)",
        "shortName": "Financial Aid Office",
        "category": "administrative",
        "building": "Old Administration Building",
        "room": "Room 04, Ground Floor",
        "lat": 24.93855,
        "lon": 67.11980,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 47,
    },
    {
        "slug": "registrar",
        "name": "Registrar's Office",
        "shortName": "Registrar",
        "category": "administrative",
        "building": "Administration Building",
        "room": None,
        "lat": 24.93862,
        "lon": 67.11998,
        "accuracy": "approximate",
        "requiresVisit": False,
        "sourcePage": 39,
    },
    {
        "slug": "controller-examinations",
        "name": "Controller of Examinations / Examination Section",
        "shortName": "Examination Section",
        "category": "administrative",
        "building": "Administration complex",
        "room": None,
        "lat": 24.93820,
        "lon": 67.11955,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 36,
    },
    {
        "slug": "semester-examination-cell",
        "name": "Semester Examination Cell",
        "shortName": "Semester Examination Cell",
        "category": "administrative",
        "building": "Administration complex",
        "room": None,
        "lat": 24.93810,
        "lon": 67.11945,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 27,
    },
    {
        "slug": "library",
        "name": "Dr. Mahmud Husain Library — Circulation Section",
        "shortName": "Dr. Mahmud Husain Library",
        "category": "service",
        "building": "Dr. Mahmud Husain Library",
        "room": "Circulation Section",
        "lat": 24.9394117,
        "lon": 67.1207676,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 42,
    },
    {
        "slug": "cs-department",
        "name": "Department of Computer Science (UBIT)",
        "shortName": "Computer Science (UBIT)",
        "category": "academic",
        "building": "Umair Basha Institute of Information Technology (UBIT)",
        "room": None,
        "lat": 24.9456162,
        "lon": 67.1154110,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 25,
    },
    {
        "slug": "faculty-science-dean",
        "name": "Dean, Faculty of Science",
        "shortName": "Faculty of Science Dean",
        "category": "academic",
        "building": "Faculty of Science complex",
        "room": None,
        "lat": 24.93980,
        "lon": 67.11860,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 26,
    },
    {
        "slug": "faculty-arts-dean",
        "name": "Dean, Faculty of Arts & Social Sciences",
        "shortName": "Faculty of Arts Dean",
        "category": "academic",
        "building": "Arts Lobby",
        "room": None,
        "lat": 24.9375118,
        "lon": 67.1196195,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 26,
    },
    {
        "slug": "campus-security",
        "name": "Office of Campus & Security Affairs",
        "shortName": "Campus Security Office",
        "category": "administrative",
        "building": "Security Office near Silver Jubilee Gate",
        "room": None,
        "lat": 24.93135,
        "lon": 67.11845,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 53,
    },
    {
        "slug": "transport-office",
        "name": "Transport Office / University Shuttle Depot",
        "shortName": "Transport Office",
        "category": "service",
        "building": "University Shuttle Depot",
        "room": None,
        "lat": 24.9415924,
        "lon": 67.1182217,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 52,
    },
    {
        "slug": "hostel-administration",
        "name": "Girls' Hostel Administration (Aiwan-e-Liaquat)",
        "shortName": "Girls' Hostel Administration",
        "category": "service",
        "building": "Aiwan-e-Liaquat Hostel",
        "room": "Hostel Administration Office",
        "lat": 24.9401012,
        "lon": 67.1186277,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 46,
    },
    {
        "slug": "medical-clinic",
        "name": "University Medical Clinic",
        "shortName": "Medical Clinic",
        "category": "service",
        "building": "Campus clinic",
        "room": None,
        "lat": 24.93800,
        "lon": 67.11900,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 51,
    },
    {
        "slug": "physical-education",
        "name": "Directorate of Physical Education / Gymnasium",
        "shortName": "Sports & Gymnasium",
        "category": "facility",
        "building": "Gymnasium",
        "room": None,
        "lat": 24.9377913,
        "lon": 67.1180447,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 44,
    },
    {
        "slug": "qec",
        "name": "Quality Enhancement Cell (QEC)",
        "shortName": "Quality Enhancement Cell",
        "category": "administrative",
        "building": "Administration complex",
        "room": None,
        "lat": 24.93835,
        "lon": 67.11985,
        "accuracy": "approximate",
        "requiresVisit": False,
        "sourcePage": 49,
    },
    {
        "slug": "sgcpb",
        "name": "Students' Guidance, Counseling and Placement Bureau",
        "shortName": "Guidance & Placement Bureau",
        "category": "service",
        "building": "Student affairs complex",
        "room": None,
        "lat": 24.93805,
        "lon": 67.12040,
        "accuracy": "approximate",
        "requiresVisit": True,
        "sourcePage": 48,
    },
    {
        "slug": "verification-attestation",
        "name": "Verification & Attestation (Registrar)",
        "shortName": "Verification & Attestation",
        "category": "administrative",
        "building": "Handled by email / university website",
        "room": None,
        "lat": 24.93862,
        "lon": 67.11998,
        "accuracy": "approximate",
        "requiresVisit": False,
        "sourcePage": 25,
    },
    {
        "slug": "cafeteria",
        "name": "Campus Cafeteria",
        "shortName": "Campus Cafeteria",
        "category": "facility",
        "building": "Visual Studies canteen area",
        "room": None,
        "lat": 24.9367576,
        "lon": 67.1158279,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 50,
    },
    {
        "slug": "bank",
        "name": "National Bank of Pakistan — KU Branch",
        "shortName": "NBP KU Branch",
        "category": "service",
        "building": "Bank building near Arts Lobby",
        "room": None,
        "lat": 24.9398086,
        "lon": 67.1197262,
        "accuracy": "mapped",
        "requiresVisit": True,
        "sourcePage": 42,
    },
]

LANDMARKS = [
    {"id": "gate-silver-jubilee", "name": "Silver Jubilee Gate (Main Entrance)", "lat": 24.931111, "lon": 67.118333, "kind": "entrance"},
    {"id": "landmark-admin", "name": "Administration Block", "lat": 24.9384159, "lon": 67.1200377, "kind": "landmark"},
    {"id": "landmark-arts-lobby", "name": "Arts Lobby", "lat": 24.9377814, "lon": 67.1200725, "kind": "landmark"},
    {"id": "landmark-library", "name": "Dr. Mahmud Husain Library", "lat": 24.9394117, "lon": 67.1207676, "kind": "landmark"},
    {"id": "landmark-ubit", "name": "UBIT / Computer Science", "lat": 24.9456162, "lon": 67.1154110, "kind": "landmark"},
    {"id": "landmark-science", "name": "Faculty of Science area", "lat": 24.93980, "lon": 67.11860, "kind": "landmark"},
    {"id": "landmark-pharmacy", "name": "Faculty of Pharmacy", "lat": 24.9407753, "lon": 67.1177609, "kind": "landmark"},
    {"id": "landmark-zoology", "name": "Department of Zoology", "lat": 24.9408022, "lon": 67.1193758, "kind": "landmark"},
    {"id": "landmark-gym", "name": "Gymnasium", "lat": 24.9377913, "lon": 67.1180447, "kind": "landmark"},
    {"id": "landmark-hostel", "name": "Aiwan-e-Liaquat Girls Hostel", "lat": 24.9401012, "lon": 67.1186277, "kind": "landmark"},
    {"id": "landmark-shuttle", "name": "University Shuttle Depot", "lat": 24.9415924, "lon": 67.1182217, "kind": "landmark"},
    {"id": "landmark-mosque", "name": "Jamia Masjid Abu Bakar", "lat": 24.9396493, "lon": 67.1193859, "kind": "landmark"},
    {"id": "landmark-bank", "name": "NBP KU Branch", "lat": 24.9398086, "lon": 67.1197262, "kind": "landmark"},
    {"id": "landmark-visual-arts", "name": "Department of Visual Studies", "lat": 24.9373786, "lon": 67.1165711, "kind": "landmark"},
    {"id": "landmark-microbiology", "name": "Department of Microbiology", "lat": 24.9399155, "lon": 67.1184208, "kind": "landmark"},
    {"id": "landmark-geography", "name": "Department of Geography", "lat": 24.9405514, "lon": 67.1226039, "kind": "landmark"},
    {"id": "landmark-mass-comm", "name": "Department of Mass Communication", "lat": 24.9440389, "lon": 67.1146536, "kind": "landmark"},
    {"id": "landmark-commerce", "name": "Department of Commerce", "lat": 24.9396217, "lon": 67.1139498, "kind": "landmark"},
    {"id": "landmark-pharmacy-2", "name": "Faculty of Pharmacy (main block)", "lat": 24.9407753, "lon": 67.1177609, "kind": "landmark"},
    {"id": "landmark-football", "name": "KU Football Ground", "lat": 24.9355949, "lon": 67.1169061, "kind": "landmark"},
]


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


def point_in_polygon(lat: float, lon: float, polygon: list[tuple[float, float]]) -> bool:
    """Ray casting. Polygon points are (lat, lon)."""
    inside = False
    j = len(polygon) - 1
    for i in range(len(polygon)):
        yi, xi = polygon[i]
        yj, xj = polygon[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def main() -> None:
    tree = ET.parse(OSM)
    root = tree.getroot()

    coords: dict[str, tuple[float, float]] = {}
    for n in root.findall("node"):
        lat, lon = float(n.get("lat")), float(n.get("lon"))
        if MIN_LAT <= lat <= MAX_LAT and MIN_LON <= lon <= MAX_LON:
            coords[n.get("id")] = (lat, lon)

    # Official OSM campus boundary (way 687471093). Restrict the walkable graph
    # to the campus so routes cannot cut through NED or the surrounding city.
    campus_polygon: list[tuple[float, float]] = []
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        if tags.get("name:en") == "University of Karachi" and tags.get("amenity") == "university":
            campus_polygon = [coords[r] for r in (nd.get("ref") for nd in w.findall("nd")) if r in coords]
            break
    if len(campus_polygon) < 3:
        raise SystemExit("Campus polygon not found in OSM extract.")

    adj: dict[str, set[str]] = defaultdict(set)
    edge_geom: dict[tuple[str, str], list[tuple[float, float]]] = {}
    way_names: dict[str, str] = {}

    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        if tags.get("highway") not in WALKABLE:
            continue
        refs = [nd.get("ref") for nd in w.findall("nd")]
        name = tags.get("name")
        for a, b in zip(refs, refs[1:]):
            if a == b or a not in coords or b not in coords:
                continue
            if not point_in_polygon(*coords[a], campus_polygon) or not point_in_polygon(*coords[b], campus_polygon):
                continue
            adj[a].add(b)
            adj[b].add(a)
            if name:
                way_names[a] = name
                way_names[b] = name

    # Largest connected component containing the Administration Block. The
    # OSM "Administration Block" node itself is a barrier and is not part of the
    # path network, so seed from the nearest *walkable* node instead.
    def nearest_node(lat: float, lon: float, pool: dict | set | None = None) -> str | None:
        best, best_d = None, float("inf")
        candidates = pool.keys() if isinstance(pool, dict) else (pool if pool else coords.keys())
        for nid in candidates:
            nlat, nlon = coords[nid]
            d = haversine((lat, lon), (nlat, nlon))
            if d < best_d:
                best, best_d = nid, d
        return best

    seed = nearest_node(24.9384159, 67.1200377, adj)
    if seed is None:
        raise SystemExit("No OSM nodes found inside the campus bounding box.")

    seen = {seed}
    stack = [seed]
    while stack:
        cur = stack.pop()
        for nxt in adj[cur]:
            if nxt not in seen:
                seen.add(nxt)
                stack.append(nxt)

    # Keep only the main component.
    nodes: dict[str, dict] = {}
    for nid in seen:
        lat, lon = coords[nid]
        nodes[nid] = {
            "id": f"osm-{nid}",
            "name": way_names.get(nid),
            "lat": round(lat, 7),
            "lon": round(lon, 7),
            "kind": "junction",
        }

    edges: list[dict] = []
    edge_set: set[tuple[str, str]] = set()
    for nid in seen:
        for other in adj[nid]:
            if other not in seen:
                continue
            a, b = sorted((nid, other))
            if (a, b) in edge_set:
                continue
            edge_set.add((a, b))
            dist = haversine(coords[a], coords[b])
            edges.append({
                "from": f"osm-{a}",
                "to": f"osm-{b}",
                "distance": round(dist, 1),
            })

    # Attach offices and landmarks to the nearest graph node.
    def attach(item: dict, kind: str, slug: str | None = None) -> None:
        if kind == "office":
            node_id = f"office-{slug}"
        else:
            raw = item["id"]
            base = raw[len("landmark-"):] if raw.startswith("landmark-") else raw
            node_id = f"landmark-{base}"
        lat, lon = item["lat"], item["lon"]
        nodes[node_id] = {
            "id": node_id,
            "name": item.get("shortName") or item["name"],
            "lat": round(lat, 7),
            "lon": round(lon, 7),
            "kind": kind,
            "officeSlug": slug,
        }
        # nearest graph node in the main component
        best, best_d = None, float("inf")
        for nid in seen:
            nlat, nlon = coords[nid]
            d = haversine((lat, lon), (nlat, nlon))
            if d < best_d:
                best, best_d = nid, d
        if best is None:
            return
        edges.append({
            "from": node_id,
            "to": f"osm-{best}",
            "distance": round(max(best_d, 1.0), 1),
            "access": True,
        })

    for office in OFFICES:
        attach(office, "office", office["slug"])

    for lm in LANDMARKS:
        attach(lm, "landmark")

    graph = {
        "meta": {
            "source": "OpenStreetMap contributors (ODbL)",
            "bbox": [MIN_LAT, MIN_LON, MAX_LAT, MAX_LON],
            "generatedBy": "scripts/build-campus-graph.py",
            "nodeCount": len(nodes),
            "edgeCount": len(edges),
        },
        "nodes": sorted(nodes.values(), key=lambda n: n["id"]),
        "edges": edges,
        "offices": OFFICES,
        "landmarks": LANDMARKS,
    }
    OUT.write_text(json.dumps(graph, indent=2), encoding="utf-8")

    # Sanity report
    print(f"nodes={len(nodes)} edges={len(edges)} component_seed={seed}")
    def distance_between(a: str, b: str) -> float | None:
        import heapq
        dist = {a: 0.0}
        pq = [(0.0, a)]
        g: dict[str, list[tuple[str, float]]] = defaultdict(list)
        for e in edges:
            g[e["from"]].append((e["to"], e["distance"]))
            g[e["to"]].append((e["from"], e["distance"]))
        while pq:
            d, cur = heapq.heappop(pq)
            if cur == b:
                return d
            if d > dist.get(cur, float("inf")):
                continue
            for nxt, w in g[cur]:
                nd = d + w
                if nd < dist.get(nxt, float("inf")):
                    dist[nxt] = nd
                    heapq.heappush(pq, (nd, nxt))
        return None

    for slug in ["students-advisor", "library", "cs-department", "campus-security"]:
        d = distance_between("landmark-gate-silver-jubilee", f"office-{slug}")
        print(f"gate -> {slug}: {None if d is None else round(d)} m")


if __name__ == "__main__":
    main()
