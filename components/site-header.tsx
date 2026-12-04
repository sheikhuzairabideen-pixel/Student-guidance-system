"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, Map, MessageSquareText } from "lucide-react";
import { CompassMark } from "@/components/ui/compass-mark";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Assistant", icon: MessageSquareText },
  { href: "/directory", label: "Directory", icon: Map },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1400px] items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-3" aria-label="KU Compass home">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-surface shadow-sm">
            <CompassMark className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-[17px] font-semibold leading-tight tracking-tight">
              KU Compass
            </span>
            <span className="hidden text-[11px] uppercase tracking-[0.12em] text-muted sm:block">
              University of Karachi
            </span>
          </span>
        </Link>

        <nav className="ml-2 flex items-center gap-1" aria-label="Primary">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent-soft text-accent-hover"
                    : "text-muted hover:bg-subtle hover:text-ink",
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-muted md:flex">
            <BookOpenText className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
            Handbook 2026
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
          </span>
        </div>
      </div>
    </header>
  );
}
