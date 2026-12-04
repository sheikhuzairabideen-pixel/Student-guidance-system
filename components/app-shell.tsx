"use client";

import { useCallback, useMemo, useState } from "react";
import { Map as MapIcon, MessageSquareText } from "lucide-react";
import { ChatPanel } from "@/components/chat/chat-panel";
import { createEntryId, type ChatEntry, type LocationPoint } from "@/components/chat/types";
import { MapPanel } from "@/components/map/map-panel";
import type {
  ChatResponse,
  NavigationDecision,
  Office,
  RouteResult,
  StartingPoint,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const DEFAULT_ORIGIN: StartingPoint = {
  id: "gate-silver-jubilee",
  name: "Silver Jubilee Gate (Main Entrance)",
  lat: 24.931111,
  lng: 67.118333,
  kind: "entrance",
};

interface AppShellProps {
  offices: Office[];
  startingPoints: StartingPoint[];
  initialOfficeSlug?: string | null;
}

type MobileTab = "assistant" | "map";

export function AppShell({ offices, startingPoints, initialOfficeSlug }: AppShellProps) {
  const initialOrigin = startingPoints[0] ?? DEFAULT_ORIGIN;
  const initialOffice = useMemo(
    () => offices.find((office) => office.slug === initialOfficeSlug) ?? null,
    [offices, initialOfficeSlug],
  );

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [location, setLocation] = useState<LocationPoint | null>(null);
  const [origin, setOrigin] = useState<StartingPoint>(initialOrigin);
  const [destinationSlug, setDestinationSlug] = useState<string | null>(
    initialOffice?.slug ?? null,
  );
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [decision, setDecision] = useState<NavigationDecision | null>(null);

  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [tab, setTab] = useState<MobileTab>("assistant");

  const history = useMemo(
    () => entries.map((entry) => ({ role: entry.role, content: entry.content })),
    [entries],
  );

  const attachRouteToEntry = useCallback((officeSlug: string, nextRoute: RouteResult) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.role === "assistant" && entry.navigation?.officeSlug === officeSlug
          ? {
              ...entry,
              navigation: { ...entry.navigation, route: nextRoute, needsLocation: false },
            }
          : entry,
      ),
    );
    setDecision((current) =>
      current && current.officeSlug === officeSlug
        ? { ...current, route: nextRoute, needsLocation: false }
        : current,
    );
  }, []);

  const requestRoute = useCallback(
    async (from: StartingPoint, officeSlug: string) => {
      setRouteLoading(true);
      setRouteError(null);
      try {
        const response = await fetch("/api/route", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            origin: { lat: from.lat, lng: from.lng, label: from.name },
            destinationOfficeSlug: officeSlug,
          }),
        });
        const json = await response.json();
        if (!response.ok || !json.ok) {
          throw new Error(json.error?.message ?? "Could not build the walking route.");
        }
        const nextRoute = json.data as RouteResult;
        setRoute(nextRoute);
        setDestinationSlug(officeSlug);
        attachRouteToEntry(officeSlug, nextRoute);
        if (typeof window !== "undefined" && window.innerWidth < 1024) setTab("map");
      } catch (routeFailure) {
        setRouteError(
          routeFailure instanceof Error ? routeFailure.message : "Could not build the walking route.",
        );
      } finally {
        setRouteLoading(false);
      }
    },
    [attachRouteToEntry],
  );

  const decisionOfficeSlug = decision?.officeSlug ?? null;

  const handleOriginChange = useCallback(
    (point: StartingPoint, options: { routeToPending?: boolean } = {}) => {
      setOrigin(point);
      setLocation({ lat: point.lat, lng: point.lng, label: point.name });
      setRouteError(null);
      if (options.routeToPending && decisionOfficeSlug) {
        void requestRoute(point, decisionOfficeSlug);
      }
    },
    [decisionOfficeSlug, requestRoute],
  );

  const selectLocation = useCallback(
    (slug: string) => {
      const office = offices.find((item) => item.slug === slug);
      setDestinationSlug(office ? office.slug : null);
      setRoute(null);
      setRouteError(null);
      if (office) {
        setDecision((current) =>
          current
            ? { ...current, officeSlug: office.slug, officeName: office.shortName }
            : current,
        );
      }
    },
    [offices],
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || pending) return;

      const userEntry: ChatEntry = {
        id: createEntryId(),
        role: "user",
        content: message,
      };
      setEntries((current) => [...current, userEntry]);
      setPending(true);
      setError(null);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message,
            history: history.slice(-8),
            location,
          }),
        });
        const json = await response.json();
        if (!response.ok || !json.ok) {
          throw new Error(json.error?.message ?? "The guidance service is unavailable.");
        }

        const data = json.data as ChatResponse;
        const assistantEntry: ChatEntry = {
          id: createEntryId(),
          role: "assistant",
          content: data.answer,
          citations: data.citations,
          navigation: data.navigation,
          mode: data.mode,
          followUps: data.followUps,
        };
        setEntries((current) => [...current, assistantEntry]);
        setDecision(data.navigation);

        if (data.navigation?.officeSlug) {
          setDestinationSlug(data.navigation.officeSlug);
        }
        if (data.navigation?.route) {
          setRoute(data.navigation.route);
          if (typeof window !== "undefined" && window.innerWidth < 1024) setTab("map");
        } else if (data.navigation?.required) {
          setRoute(null);
        }
      } catch (failure) {
        const messageText =
          failure instanceof Error ? failure.message : "Something went wrong. Please try again.";
        setError(messageText);
        setEntries((current) => [
          ...current,
          {
            id: createEntryId(),
            role: "assistant",
            content:
              "I couldn't reach the guidance service just now. Please check that the server is running and try again.",
          },
        ]);
      } finally {
        setPending(false);
      }
    },
    [history, location, pending],
  );

  const clearLocation = useCallback(() => {
    setLocation(null);
  }, []);

  return (
    <main className="flex h-[calc(100dvh-4rem)] flex-col overflow-hidden">
      <div className="flex items-center gap-1 border-b border-line bg-surface px-3 py-2 lg:hidden">
        <button
          type="button"
          onClick={() => setTab("assistant")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            tab === "assistant" ? "bg-accent-soft text-accent-hover" : "text-muted",
          )}
          aria-pressed={tab === "assistant"}
        >
          <MessageSquareText className="h-4 w-4" strokeWidth={1.75} />
          Assistant
        </button>
        <button
          type="button"
          onClick={() => setTab("map")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
            tab === "map" ? "bg-accent-soft text-accent-hover" : "text-muted",
          )}
          aria-pressed={tab === "map"}
        >
          <MapIcon className="h-4 w-4" strokeWidth={1.75} />
          Map
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <section
          aria-label="Assistant"
          className={cn(
            "min-h-0 w-full flex-col border-line bg-base lg:flex lg:w-[46%] lg:max-w-[640px] lg:min-w-[400px] lg:border-r xl:w-[42%]",
            tab === "assistant" ? "flex" : "hidden",
          )}
        >
          <ChatPanel
            entries={entries}
            pending={pending}
            error={error}
            location={location}
            startingPoints={startingPoints}
            onSend={sendMessage}
            onPickLocation={(point) =>
              handleOriginChange(point, { routeToPending: true })
            }
            onOpenMap={() => setTab("map")}
            onClearLocation={clearLocation}
          />
        </section>

        <section
          aria-label="Campus map"
          className={cn("min-h-0 flex-1 lg:block", tab === "map" ? "block" : "hidden")}
        >
          <MapPanel
            offices={offices}
            startingPoints={startingPoints}
            origin={origin}
            onOriginChange={handleOriginChange}
            destinationSlug={destinationSlug}
            onDestinationChange={selectLocation}
            route={route}
            onClearRoute={() => setRoute(null)}
            decision={decision}
            routeLoading={routeLoading}
            routeError={routeError}
            onRequestRoute={(from, slug) => void requestRoute(from, slug)}
            active={tab === "map"}
          />
        </section>
      </div>
    </main>
  );
}
