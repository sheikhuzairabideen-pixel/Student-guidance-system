"use client";

import { useEffect } from "react";
import L from "leaflet";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
} from "react-leaflet";
import type { Office, RouteResult, StartingPoint } from "@/lib/types";

const CAMPUS_CENTER: [number, number] = [24.9385, 67.1195];

interface CampusMapProps {
  offices: Office[];
  route: RouteResult | null;
  origin: StartingPoint | null;
  destination: Office | null;
  active: boolean;
}

function FitRoute({
  route,
  destination,
  active,
}: {
  route: RouteResult | null;
  destination: Office | null;
  active: boolean;
}) {
  const map = useMap();

  // The map can be mounted but hidden (mobile tab). Re-measure whenever it
  // becomes visible, and fit the route after the container has a real size.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      map.invalidateSize();
      if (route && route.path.length > 1) {
        const bounds = L.latLngBounds(
          route.path.map((point) => [point.lat, point.lng] as [number, number]),
        );
        map.fitBounds(bounds, { padding: [56, 56], maxZoom: 17, animate: false });
      } else if (destination) {
        map.setView([destination.latitude, destination.longitude], 16, { animate: false });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [route, destination, map, active]);

  return null;
}

export function CampusMap({ offices, route, origin, destination, active }: CampusMapProps) {
  const originPoint = route?.origin ?? (origin ? { lat: origin.lat, lng: origin.lng, name: origin.name } : null);
  const destinationPoint =
    route?.destination ??
    (destination
      ? {
          lat: destination.latitude,
          lng: destination.longitude,
          name: destination.shortName,
        }
      : null);

  const routePositions: Array<[number, number]> =
    route?.path.map((point) => [point.lat, point.lng]) ?? [];

  return (
    <MapContainer
      center={CAMPUS_CENTER}
      zoom={15}
      zoomControl={false}
      scrollWheelZoom
      className="h-full w-full"
      preferCanvas
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ZoomControl position="bottomright" />

      {offices.map((office) => {
        const selected = destination?.slug === office.slug;
        return (
          <CircleMarker
            key={office.slug}
            center={[office.latitude, office.longitude]}
            radius={selected ? 7 : 4.5}
            pathOptions={{
              color: selected ? "#b3261e" : "#0f6b3f",
              fillColor: selected ? "#b3261e" : "#0f6b3f",
              fillOpacity: selected ? 0.85 : 0.32,
              weight: selected ? 2 : 1.25,
            }}
          >
            <Popup>
              <strong>{office.shortName}</strong>
              <br />
              {office.building ?? office.category}
              {office.room ? ` · ${office.room}` : ""}
            </Popup>
          </CircleMarker>
        );
      })}

      {routePositions.length > 1 ? (
        <>
          <Polyline
            positions={routePositions}
            pathOptions={{ color: "#ffffff", weight: 9, opacity: 0.85, lineCap: "round" }}
          />
          <Polyline
            positions={routePositions}
            pathOptions={{ color: "#0f6b3f", weight: 5, opacity: 0.95, lineCap: "round" }}
          />
        </>
      ) : null}

      {originPoint ? (
        <CircleMarker
          center={[originPoint.lat, originPoint.lng]}
          radius={8}
          pathOptions={{ color: "#ffffff", fillColor: "#a97a22", fillOpacity: 1, weight: 3 }}
        >
          <Popup>
            <strong>Start</strong>
            <br />
            {originPoint.name ?? "Your location"}
          </Popup>
        </CircleMarker>
      ) : null}

      {destinationPoint ? (
        <CircleMarker
          center={[destinationPoint.lat, destinationPoint.lng]}
          radius={9}
          pathOptions={{ color: "#ffffff", fillColor: "#b3261e", fillOpacity: 1, weight: 3 }}
        >
          <Popup>
            <strong>Destination</strong>
            <br />
            {destinationPoint.name ?? destination?.shortName ?? "Office"}
          </Popup>
        </CircleMarker>
      ) : null}

      <FitRoute route={route} destination={destination} active={active} />
    </MapContainer>
  );
}
