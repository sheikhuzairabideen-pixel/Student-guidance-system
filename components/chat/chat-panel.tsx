"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpenText,
  Compass,
  Footprints,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { ChatEntry, LocationPoint } from "@/components/chat/types";
import { CompassMark } from "@/components/ui/compass-mark";
import type { NavigationDecision, StartingPoint } from "@/lib/types";
import { cn, formatDistance, formatDuration } from "@/lib/utils";

interface ChatPanelProps {
  entries: ChatEntry[];
  pending: boolean;
  error: string | null;
  location: LocationPoint | null;
  startingPoints: StartingPoint[];
  onSend: (text: string) => void;
  onPickLocation: (point: StartingPoint) => void;
  onOpenMap: () => void;
  onClearLocation: () => void;
}

const SUGGESTIONS = [
  "I lost my student ID card",
  "How do I apply for a vehicle pass?",
  "Where is the library?",
  "How can I verify my degree?",
];

export function ChatPanel({
  entries,
  pending,
  error,
  location,
  startingPoints,
  onSend,
  onPickLocation,
  onOpenMap,
  onClearLocation,
}: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries.length, pending]);

  const handleFollowUp = (text: string) => {
    const normalized = text.toLowerCase();
    if (normalized.startsWith("i'm at") || normalized.startsWith("im at")) {
      const point = startingPoints.find((item) => {
        const short = item.name.split(" (")[0].toLowerCase();
        return normalized.includes(short) || normalized.includes(item.name.toLowerCase());
      });
      if (point) {
        onPickLocation(point);
        return;
      }
    }
    onSend(text);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-6">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent-soft text-accent">
          <CompassMark className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-[17px] font-semibold leading-tight">Ask KU Compass</h1>
          <p className="truncate text-xs text-muted">
            Grounded in the Student Handbook 2026
          </p>
        </div>
        <span className="ml-auto hidden items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 py-1 text-[11px] font-medium text-muted sm:flex">
          <Sparkles className="h-3.5 w-3.5 text-gold" strokeWidth={1.75} />
          RAG
        </span>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-[560px] flex-col gap-5">
          {entries.length === 0 ? (
            <EmptyState onSend={onSend} />
          ) : (
            entries.map((entry) => (
              <MessageRow
                key={entry.id}
                entry={entry}
                startingPoints={startingPoints}
                onPickLocation={onPickLocation}
                onOpenMap={onOpenMap}
                onFollowUp={handleFollowUp}
              />
            ))
          )}

          {pending ? <TypingRow /> : null}
          {error ? (
            <div className="rounded-xl border border-error/30 bg-error/5 px-3 py-2 text-sm text-error">
              {error}
            </div>
          ) : null}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t border-line bg-base/95 px-4 pb-3 pt-3 sm:px-6">
        <div className="mx-auto max-w-[560px]">
          {location ? (
            <div className="mb-2 flex items-center gap-2 text-xs text-muted">
              <MapPin className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              <span>
                Routing from <span className="font-medium text-ink">{location.label}</span>
              </span>
              <button
                type="button"
                onClick={onClearLocation}
                className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-muted hover:bg-subtle hover:text-ink"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            </div>
          ) : null}
          <Composer onSend={onSend} disabled={pending} />
          <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
            Answers come only from the handbook. Confirm time-sensitive details with the office.
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onSend }: { onSend: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center px-1 pt-6 text-center sm:pt-10">
      <div className="relative grid h-20 w-20 place-items-center rounded-full border border-line bg-surface text-accent shadow-sm">
        <CompassMark className="h-11 w-11" />
        <span className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full border border-gold/30 bg-gold-soft text-gold">
          <Compass className="h-4 w-4" strokeWidth={1.75} />
        </span>
      </div>
      <h2 className="mt-5 max-w-sm font-display text-2xl font-semibold leading-snug">
        Find the right office, not just the right answer.
      </h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
        Ask about university rules, procedures, or where to go. When a visit is needed,
        KU Compass draws the walking route from your location.
      </p>
      <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onSend(suggestion)}
            className="group flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-3 text-left text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-accent-soft/40"
          >
            <span>{suggestion}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-accent" />
          </button>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2 rounded-full bg-subtle px-3 py-1.5 text-[11px] text-muted">
        <BookOpenText className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
        Student Handbook 2026 · 61 pages · page citations included
      </div>
    </div>
  );
}

function MessageRow({
  entry,
  startingPoints,
  onPickLocation,
  onOpenMap,
  onFollowUp,
}: {
  entry: ChatEntry;
  startingPoints: StartingPoint[];
  onPickLocation: (point: StartingPoint) => void;
  onOpenMap: () => void;
  onFollowUp: (text: string) => void;
}) {
  if (entry.role === "user") {
    return (
      <div className="ml-auto max-w-[86%] animate-rise rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm leading-relaxed text-surface shadow-sm">
        {entry.content}
      </div>
    );
  }

  return (
    <article className="animate-rise">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <CompassMark className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink">KU Compass</span>
            <span className="rounded-full border border-line px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
              {entry.mode === "llm" ? "AI + handbook" : "Handbook excerpt"}
            </span>
          </div>
          <div className="mt-1.5 whitespace-pre-line text-[15px] leading-[1.7] text-ink">
            {entry.content}
          </div>

          {entry.citations && entry.citations.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <BookOpenText className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
              {entry.citations.map((citation, index) => (
                <span
                  key={`${citation.page}-${index}`}
                  title={`${citation.section ? `${citation.section} — ` : ""}${citation.excerpt}`}
                  className="cursor-help rounded-full border border-line bg-subtle px-2 py-0.5 font-mono text-[11px] text-muted"
                >
                  p. {citation.page}
                  {citation.pageEnd > citation.page ? `–${citation.pageEnd}` : ""}
                </span>
              ))}
            </div>
          ) : null}

          {entry.navigation ? (
            <NavigationCard
              navigation={entry.navigation}
              startingPoints={startingPoints}
              onPickLocation={onPickLocation}
              onOpenMap={onOpenMap}
            />
          ) : null}

          {entry.followUps && entry.followUps.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {entry.followUps.map((followUp) => (
                <button
                  key={followUp}
                  type="button"
                  onClick={() => onFollowUp(followUp)}
                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent/40 hover:bg-accent-soft/50 hover:text-accent-hover"
                >
                  {followUp}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function NavigationCard({
  navigation,
  startingPoints,
  onPickLocation,
  onOpenMap,
}: {
  navigation: NavigationDecision;
  startingPoints: StartingPoint[];
  onPickLocation: (point: StartingPoint) => void;
  onOpenMap: () => void;
}) {
  if (navigation.clarification) {
    return (
      <div className="mt-3 rounded-2xl border border-gold/40 bg-gold-soft/70 p-3.5">
        <p className="label-caps text-gold">A quick question</p>
        <p className="mt-1 text-sm leading-relaxed text-ink">{navigation.clarification}</p>
      </div>
    );
  }

  if (navigation.online && !navigation.required) {
    return (
      <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-line bg-subtle/70 p-3.5">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface text-accent">
          <BookOpenText className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div>
          <p className="label-caps text-muted">No campus visit needed</p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink">
            {navigation.reason ?? "This is handled online or by email."}
          </p>
        </div>
      </div>
    );
  }

  if (!navigation.required) return null;

  const route = navigation.route;

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-accent/25 bg-surface shadow-sm">
      <div className="flex items-start gap-3 border-b border-line bg-accent-soft/50 p-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-surface">
          <MapPin className="h-4.5 w-4.5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="label-caps text-accent">Office to visit</p>
          <p className="font-display text-base font-semibold leading-tight text-ink">
            {navigation.officeName ?? "Relevant office"}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted">{navigation.reason}</p>
        </div>
      </div>

      {route ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Footprints className="h-4 w-4 text-accent" strokeWidth={1.75} />
            {formatDistance(route.distanceM)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted">
            <Compass className="h-4 w-4" strokeWidth={1.75} />
            {formatDuration(route.durationMin)} walk
          </span>
          <span className="rounded-full bg-subtle px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
            {route.engine === "java" ? "Java Dijkstra" : "TS fallback"}
          </span>
          <button
            type="button"
            onClick={onOpenMap}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-surface transition-colors hover:bg-accent-hover"
          >
            View route
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="p-3.5">
          <p className="text-sm text-ink">
            {navigation.needsLocation
              ? "Where are you on campus right now?"
              : "Open the map to choose your starting point and draw the route."}
          </p>
          {navigation.needsLocation ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {startingPoints.slice(0, 3).map((point) => (
                <button
                  key={point.id}
                  type="button"
                  onClick={() => onPickLocation(point)}
                  className="rounded-full border border-accent/30 bg-accent-soft/60 px-2.5 py-1 text-[11px] font-medium text-accent-hover transition-colors hover:bg-accent-soft"
                >
                  I&apos;m at {point.name.split(" (")[0]}
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenMap}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle"
            >
              Open map
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function TypingRow() {
  return (
    <div className="flex items-center gap-2.5 text-muted">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-soft text-accent">
        <CompassMark className="h-4 w-4" />
      </span>
      <span className="flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 text-xs">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
        Searching the handbook…
      </span>
    </div>
  );
}

function Composer({ onSend, disabled }: { onSend: (text: string) => void; disabled: boolean }) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const submit = () => {
    if (!value.trim() || disabled) return;
    onSend(value);
    setValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-sm focus-within:border-accent/60"
    >
      <label htmlFor="chat-input" className="sr-only">
        Ask a question about University of Karachi student guidance
      </label>
      <textarea
        id="chat-input"
        ref={textareaRef}
        rows={1}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          setValue(event.target.value);
          const element = event.currentTarget;
          element.style.height = "auto";
          element.style.height = `${Math.min(element.scrollHeight, 128)}px`;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        placeholder="Ask about a rule, a form, or where to go…"
        className="scroll-thin max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] leading-relaxed text-ink outline-none placeholder:text-muted/80 disabled:opacity-60"
      />
      <button
        type="submit"
        disabled={disabled || value.trim().length === 0}
        aria-label="Send message"
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors",
          disabled || value.trim().length === 0
            ? "cursor-not-allowed bg-subtle text-muted"
            : "bg-accent text-surface hover:bg-accent-hover",
        )}
      >
        {disabled ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </button>
    </form>
  );
}
