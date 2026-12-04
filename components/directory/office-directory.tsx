"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  Mail,
  MapPin,
  Phone,
  Search,
  Footprints,
  BookOpenText,
} from "lucide-react";
import type { Office, OfficeCategory } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORIES: Array<{ id: OfficeCategory | "all"; label: string }> = [
  { id: "all", label: "All offices" },
  { id: "administrative", label: "Administrative" },
  { id: "academic", label: "Academic" },
  { id: "service", label: "Services" },
  { id: "facility", label: "Facilities" },
];

const CATEGORY_LABEL: Record<OfficeCategory, string> = {
  administrative: "Administrative",
  academic: "Academic",
  service: "Service",
  facility: "Facility",
};

export function OfficeDirectory({ offices }: { offices: Office[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<OfficeCategory | "all">("all");
  const [visitOnly, setVisitOnly] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return offices.filter((office) => {
      if (category !== "all" && office.category !== category) return false;
      if (visitOnly && !office.requiresVisit) return false;
      if (!needle) return true;
      const haystack = [
        office.name,
        office.shortName,
        office.description,
        office.building,
        office.room,
        ...office.services,
        ...office.keywords,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [offices, query, category, visitOnly]);

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-line bg-base/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <label htmlFor="office-search" className="sr-only">
              Search offices and services
            </label>
            <input
              id="office-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search offices, services, or keywords…"
              className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-3 text-sm text-ink outline-none focus:border-accent/60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  category === item.id
                    ? "border-accent/30 bg-accent-soft text-accent-hover"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setVisitOnly((value) => !value)}
              className={cn(
                "ml-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                visitOnly
                  ? "border-gold/40 bg-gold-soft text-gold"
                  : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
              aria-pressed={visitOnly}
            >
              <Footprints className="h-3.5 w-3.5" strokeWidth={1.75} />
              In-person
            </button>
          </div>
        </div>
      </div>

      <p className="mb-4 text-xs text-muted">
        Showing <span className="font-semibold text-ink">{filtered.length}</span> of {offices.length}{" "}
        offices and facilities.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
          <p className="font-display text-lg font-semibold">No offices match that search.</p>
          <p className="mt-1 text-sm text-muted">Try a service such as “library card” or “fee waiver”.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((office) => (
            <article
              key={office.slug}
              className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_0_rgba(22,36,28,0.02)] transition-shadow hover:shadow-[0_18px_40px_-32px_rgba(22,36,28,0.45)]"
            >
              <div className="flex items-start gap-2">
                <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                  {CATEGORY_LABEL[office.category]}
                </span>
                {office.requiresVisit ? (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                    <Footprints className="h-3 w-3" strokeWidth={1.75} />
                    Visit
                  </span>
                ) : (
                  <span className="ml-auto rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold">
                    Online
                  </span>
                )}
              </div>

              <h3 className="mt-2 font-display text-[17px] font-semibold leading-snug">
                {office.shortName}
              </h3>
              <p className="mt-0.5 text-xs text-muted">{office.name}</p>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink/90">
                {office.description}
              </p>

              <dl className="mt-3 space-y-1 text-xs text-muted">
                {office.building ? (
                  <div className="flex items-start gap-1.5">
                    <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span>
                      {office.building}
                      {office.room ? ` · ${office.room}` : ""}
                    </span>
                  </div>
                ) : null}
                {office.phone ? (
                  <div className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="font-mono">{office.phone}</span>
                  </div>
                ) : null}
                {office.email ? (
                  <div className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <a href={`mailto:${office.email}`} className="truncate text-accent hover:underline">
                      {office.email}
                    </a>
                  </div>
                ) : null}
                {office.sourcePage ? (
                  <div className="flex items-center gap-1.5">
                    <BookOpenText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span>Handbook p. {office.sourcePage}</span>
                  </div>
                ) : null}
              </dl>

              <div className="mt-3 flex flex-wrap gap-1">
                {office.services.slice(0, 3).map((service) => (
                  <span
                    key={service}
                    className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted"
                  >
                    {service}
                  </span>
                ))}
              </div>

              <div className="mt-auto flex items-center gap-2 pt-4">
                <Link
                  href={`/?office=${encodeURIComponent(office.slug)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-surface transition-colors hover:bg-accent-hover"
                >
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Directions
                </Link>
                <Link
                  href={`/?office=${encodeURIComponent(office.slug)}`}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-ink"
                >
                  Ask about it
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
