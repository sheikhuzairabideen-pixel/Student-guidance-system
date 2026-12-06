"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  Crosshair,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Route as RouteIcon,
  X,
} from "lucide-react";
import type { NavigationDecision, Office, RouteResult, StartingPoint } from "@/lib/types";
import { cn, formatDistance, formatDuration } from "@/lib/utils";

const CampusMap = dynamic(() => import("./campus-map").then((module) => module.CampusMap), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-subtle text-sm text-muted">
      Loading the campus map…
    </div>
  ),
});

interface MapPanelProps {
  offices: Office[];
  startingPoints: StartingPoint[];
  origin: StartingPoint;
  onOriginChange: (point: StartingPoint) => void;
  destinationSlug: string | null;
  onDestinationChange: (slug: string) => void;
  route: RouteResult | null;
  onClearRoute: () => void;
  decision: NavigationDecision | null;
  routeLoading: boolean;
  routeError: string | null;
  onRequestRoute: (from: StartingPoint, officeSlug: string) => void;
  active: boolean;
}

export function MapPanel({
  offices,
  startingPoints,
  origin,
  onOriginChange,
  destinationSlug,
  onDestinationChange,
  route,
  onClearRoute,
  decision,
  routeLoading,
  routeError,
  onRequestRoute,
  active,
}: MapPanelProps) {
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const destination =
    offices.find((office) => office.slug === destinationSlug) ??
    offices.find((office) => office.slug === decision?.officeSlug) ??
    null;

  const effectiveSlug = destination?.slug ?? decision?.officeSlug ?? null;
  const pendingVisit = decision?.required && !route && Boolean(decision.officeSlug);

  const useMyLocation = () => {
    setGeoMessage(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMessage("This browser does not support location sharing. Pick a campus landmark instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: StartingPoint = {
          id: "device",
          name: "My current location",
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          kind: "device",
        };
        onOriginChange(point);
      },
      () => {
        setGeoMessage(
          "Location permission was denied or unavailable. Choose a campus landmark instead.",
        );
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 },
    );
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-subtle lg:relative lg:block">
      <div className="relative min-h-[180px] flex-1 lg:absolute lg:inset-0">
        <CampusMap
          offices={offices}
          route={route}
          origin={origin}
          destination={destination}
          active={active}
        />
      </div>

      <div className="z-[900] flex max-h-[46%] shrink-0 flex-col gap-2 overflow-y-auto scroll-thin border-t border-line bg-base p-3 sm:p-4 lg:pointer-events-none lg:absolute lg:inset-0 lg:max-h-none lg:justify-between lg:gap-0 lg:overflow-visible lg:border-0 lg:bg-transparent">
        <div className="pointer-events-auto w-full max-w-[360px] rounded-2xl border border-white/70 glass p-3.5 shadow-[0_18px_40px_-28px_rgba(22,36,28,0.55)]">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-surface">
              <Navigation className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <p className="label-caps text-muted">Campus route</p>
              <h2 className="font-display text-[15px] font-semibold leading-tight">
                Walk to the right office
              </h2>
            </div>
            <span className="ml-auto rounded-full border border-line bg-surface/70 px-2 py-0.5 text-[10px] font-medium text-muted">
              OSM
            </span>
          </div>

          {pendingVisit ? (
            <div className="mt-3 rounded-xl border border-gold/40 bg-gold-soft/80 px-3 py-2 text-xs leading-relaxed text-ink">
              <span className="font-semibold text-gold">One thing first:</span> tell us where you
              are so we can draw the route to {decision?.officeName ?? "the office"}.
            </div>
          ) : null}

          <div className="mt-3 space-y-2.5">
            <label className="block">
              <span className="label-caps text-muted">Starting from</span>
              <select
                value={origin.id}
                onChange={(event) => {
                  const selected = startingPoints.find((point) => point.id === event.target.value);
                  if (selected) onOriginChange(selected);
                }}
                className="mt-1 w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-sm text-ink outline-none focus:border-accent/60"
              >
                {origin.id === "device" ? <option value="device">{origin.name}</option> : null}
                {startingPoints.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.name}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={useMyLocation}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              <Crosshair className="h-3.5 w-3.5" strokeWidth={1.75} />
              Use my current location
            </button>

            <label className="block">
              <span className="label-caps text-muted">Destination office</span>
              <select
                value={destination?.slug ?? ""}
                onChange={(event) => onDestinationChange(event.target.value)}
                className="mt-1 w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-sm text-ink outline-none focus:border-accent/60"
              >
                <option value="">Choose an office…</option>
                {offices.map((office) => (
                  <option key={office.slug} value={office.slug}>
                    {office.shortName}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={!effectiveSlug || routeLoading}
              onClick={() => {
                if (effectiveSlug) onRequestRoute(origin, effectiveSlug);
              }}
              className={cn(
                "flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                !effectiveSlug || routeLoading
                  ? "cursor-not-allowed bg-subtle text-muted"
                  : "bg-accent text-surface hover:bg-accent-hover",
              )}
            >
              {routeLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RouteIcon className="h-4 w-4" strokeWidth={1.75} />
              )}
              {routeLoading ? "Drawing route…" : "Get walking route"}
            </button>

            {geoMessage ? <p className="text-[11px] leading-relaxed text-warning">{geoMessage}</p> : null}
            {routeError ? <p className="text-[11px] leading-relaxed text-error">{routeError}</p> : null}
          </div>
        </div>

        <div
          className={cn(
            "pointer-events-auto w-full max-w-[380px] rounded-2xl border border-white/70 glass shadow-[0_18px_40px_-28px_rgba(22,36,28,0.55)]",
            !route && "hidden lg:block",
          )}
        >
          {route ? (
            <div className="p-3.5 lg:max-h-[42vh] lg:overflow-y-auto lg:scroll-thin">
              <div className="flex items-start gap-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
                  <Footprints className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="label-caps text-muted">Route to</p>
                  <p className="truncate font-display text-[15px] font-semibold leading-tight">
                    {route.destination.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatDistance(route.distanceM)} · {formatDuration(route.durationMin)} walk
                    <span className="ml-1.5 rounded-full bg-subtle px-1.5 py-0.5 font-mono text-[10px] uppercase">
                      {route.engine === "java" ? "Java" : "TS"}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClearRoute}
                  aria-label="Clear route"
                  className="ml-auto grid h-7 w-7 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-3 space-y-1.5 border-t border-line pt-2.5">
                {route.steps.map((step, index) => (
                  <li key={`${step.text}-${index}`} className="flex items-start gap-2 text-xs leading-relaxed">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-subtle font-mono text-[10px] text-muted">
                      {index + 1}
                    </span>
                    <span className="text-ink">
                      {step.text}
                      {step.distanceM > 0 ? (
                        <span className="text-muted"> · {formatDistance(step.distanceM)}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="p-3.5">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-subtle text-muted">
                  <MapPin className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="label-caps text-muted">No route yet</p>
                  <p className="font-display text-[15px] font-semibold leading-tight">
                    {decision?.officeName && decision.required
                      ? `Ready to guide you to ${decision.officeName}`
                      : "Choose a destination"}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Ask the assistant a question, or pick a starting point and office above. Routes use
                OpenStreetMap footpaths and the Java Dijkstra module.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
