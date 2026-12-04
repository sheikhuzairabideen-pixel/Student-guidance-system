# UI Context

## Theme

Light, scholarly, and calm. The visual language is a modern university wayfinding desk: warm paper backgrounds, deep KU green, a brass/gold secondary accent, and generous whitespace. No dark mode in v1. The interface should feel trustworthy and academic, not like a generic chatbot.

The signature element is a **compass rose** mark that echoes the university gate and navigation. The map is treated as a first-class pane, not a modal afterthought.

## Colors

All components must use these CSS custom properties. No hardcoded hex values in components.

| Role | CSS Variable | Value |
| --- | --- | --- |
| Page background | `--bg-base` | `#f5f6f1` |
| Elevated surface | `--bg-surface` | `#ffffff` |
| Subtle surface | `--bg-subtle` | `#ecefe7` |
| Primary text | `--text-primary` | `#16241c` |
| Muted text | `--text-muted` | `#5f6d63` |
| Primary accent (KU green) | `--accent-primary` | `#0f6b3f` |
| Accent hover | `--accent-hover` | `#0b5532` |
| Accent soft | `--accent-soft` | `#e3f0e7` |
| Secondary accent (brass) | `--accent-gold` | `#a97a22` |
| Gold soft | `--accent-gold-soft` | `#f6edda` |
| Border | `--border-default` | `#dbe3da` |
| Border strong | `--border-strong` | `#b9c8bc` |
| Error | `--state-error` | `#b3261e` |
| Success | `--state-success` | `#1e7a4c` |
| Warning | `--state-warning` | `#9a6700` |
| Route line | `--route-line` | `#0f6b3f` |
| Origin marker | `--marker-origin` | `#a97a22` |
| Destination marker | `--marker-destination` | `#b3261e` |

## Typography

| Role | Font | Variable |
| --- | --- | --- |
| Display / headings | Lora (serif) | `--font-display` |
| UI text | Inter | `--font-sans` |
| Code / coordinates | JetBrains Mono | `--font-mono` |

Headings use tight tracking and a maximum of two weights (500/600). Body text is 15–16px with 1.65 line-height. Labels are 11–12px uppercase with 0.08em tracking.

## Border Radius

| Context | Class |
| --- | --- |
| Inline chips / tags | `rounded-full` |
| Buttons / inputs | `rounded-xl` |
| Cards / panels | `rounded-2xl` |
| Modals / overlays | `rounded-3xl` |

## Component Library

Custom components built on Tailwind v4 with CSS tokens. No shadcn CLI dependency. Use `lucide-react` for icons. Components live in `components/` and are split by domain: `components/chat/`, `components/map/`, `components/directory/`, `components/ui/`.

## Layout Patterns

- **App shell:** top navbar (64px) with logo, primary nav, and a "Handbook 2026" status pill.
- **Assistant page:** full-height two-pane split on desktop — chat column (min 420px, max 620px) and map/insight column (flex-1). Pane divider is a 1px border. On mobile, a segmented tab control switches between "Assistant" and "Map".
- **Chat:** centered max-width column inside the chat pane; sticky composer at the bottom with a soft top fade. Messages are not full-width bubbles — assistant messages are editorial blocks, user messages are compact green bubbles aligned right.
- **Map panel:** map fills the pane, with a floating glass control card (top-left) for origin/destination and a floating route summary card (bottom-left). Use `backdrop-blur` and a white/90 surface.
- **Directory:** responsive 1/2/3-column card grid with a sticky filter bar.
- **Empty states:** centered compass illustration, short copy, and 3–4 suggested questions.

## Icons

Lucide React, stroke 1.75. Inline `h-4 w-4`; buttons `h-5 w-5`; hero `h-8 w-8`. Icons never replace text labels for primary actions.

## Motion

- Message entrance: 180ms ease-out, translateY(6px) + fade.
- Route draw: Leaflet polyline with a subtle dash animation; no bouncing markers.
- Respect `prefers-reduced-motion`.
- No parallax or decorative animation loops.

## Accessibility

- Minimum contrast 4.5:1 for body text.
- All icon-only buttons need `aria-label`.
- Map controls must be keyboard reachable; provide a text list of directions as the non-visual equivalent.
- Focus ring: 2px `--accent-primary` with 2px offset.
