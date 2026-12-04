import { cn } from "@/lib/utils";

export function CompassMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="KU Compass"
      className={cn("h-7 w-7", className)}
      fill="none"
    >
      <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="1.4" opacity="0.35" />
      <circle cx="24" cy="24" r="15.5" stroke="currentColor" strokeWidth="1" opacity="0.2" />
      <path
        d="M24 5.5 27.6 20.4 42.5 24 27.6 27.6 24 42.5 20.4 27.6 5.5 24 20.4 20.4Z"
        fill="currentColor"
        opacity="0.92"
      />
      <path d="M24 12.5 26 22 35.5 24 26 26 24 35.5 22 26 12.5 24 22 22Z" fill="var(--color-surface, #fff)" opacity="0.55" />
      <circle cx="24" cy="24" r="2.6" fill="var(--color-surface, #fff)" />
    </svg>
  );
}
