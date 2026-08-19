---
kind: frontend_style
name: Tailwind CSS Design System with Dark-First Brand Tokens
category: frontend_style
scope:
    - '**'
source_files:
    - client/tailwind.config.js
    - client/src/index.css
    - client/postcss.config.js
    - client/package.json
    - client/src/components/layout/AppShell.jsx
---

## What system/approach is used

The frontend styling stack is built on **Tailwind CSS v3** (configured via `client/tailwind.config.js`) processed through **PostCSS** with the `autoprefixer` plugin (`client/postcss.config.js`). The build toolchain is **Vite** (`client/vite.config.js`), which compiles the single stylesheet entry `client/src/index.css` that imports Tailwind's base, components, and utilities layers. No CSS-in-JS library or component UI kit is used — all visual styling is expressed as utility classes and a small set of hand-authored Tailwind `@layer components` / `@layer utilities` abstractions.

## Key files and packages

- `client/tailwind.config.js` — central design-token source: brand palette (`brand.*`, `secondary.*`, `accent.*`), dark surfaces (`surface.*`), semantic colors (`success`, `warning`, `danger`, `info`), fonts (`Inter`, `JetBrains Mono`), radii, shadows (`glow`, `card`), animations/keyframes, and gradient backgrounds.
- `client/src/index.css` — global stylesheet that declares CSS custom properties under `:root` (design tokens for brand, surfaces, text, spacing, radius, transitions, z-index layers), applies base resets, defines reusable component classes (`.card`, `.btn*`, `.input`, `.badge*`, `.glass`, `.skeleton`, `.nav-item*`, `.page-header*`) inside `@layer components`, and adds utility classes (`.text-gradient`, `.bg-mesh`, `.spinner`, `.tab-active-indicator`) in `@layer utilities`.
- `client/postcss.config.js` — registers `tailwindcss` and `autoprefixer` plugins.
- `client/package.json` — pins `tailwindcss ^3.4.13`, `postcss ^8.4.47`, `autoprefixer ^10.4.20`, plus Vite/React tooling; no additional UI framework dependency.
- `client/src/components/layout/AppShell.jsx` (and other page/component files) — consumers of the token system, using Tailwind utility classes directly (e.g. `bg-surface-900`, `border-surface-600`, `text-brand-400`, `rounded-xl`, `shadow-glow-sm`) rather than importing CSS modules.

## Architecture and conventions

### Token model
Design tokens are defined in two complementary layers:
1. **Tailwind theme extensions** in `tailwind.config.js` expose named scales (`brand-50..950`, `surface-400..900`, etc.) so they can be referenced as `bg-brand-500`, `text-surface-300`, `border-surface-600`, `shadow-card`, `animate-fade-in`, `bg-brand-gradient`, etc.
2. **CSS custom properties** in `index.css` (`--brand-primary`, `--bg`, `--surface`, `--spacing-*`, `--radius-*`, `--transition-*`, `--z-*`) provide runtime-accessible variables used by inline styles and component logic.

This dual approach lets static Tailwind utilities drive most styling while keeping a small set of values available to JavaScript (e.g. dynamic color or spacing decisions).

### Layered CSS strategy
`index.css` follows the Tailwind layering pattern:
- `@layer base` — global resets, `html`/`body` defaults, scrollbar and selection styling.
- `@layer components` — composite UI primitives (cards, buttons, inputs, badges, dividers, nav items, glassmorphism containers, skeleton loaders, page headers). These are reused across pages instead of re-typing long class strings.
- `@layer utilities` — one-off helpers (gradient text, mesh background, spinner variants, tab indicator, scrollbar hiding).

Components consume these layers by composing Tailwind utilities; there are no separate per-component CSS files.

### Dark-first theme
The entire palette is designed around a dark surface (`#0F172A` background, `#1E293B` cards/surfaces, `#334155` borders). There is no light-mode implementation in this codebase — the `darkMode: 'class'` setting in `tailwind.config.js` is declared but not exercised by any component. All text uses high-contrast white/gray tones against dark backgrounds.

### Responsive strategy
Responsiveness is achieved purely through Tailwind's responsive prefixes (`sm:`, `lg:`) applied inline in JSX. For example, `AppShell.jsx` switches between a persistent desktop sidebar (`hidden lg:flex`) and a mobile drawer overlay (`lg:hidden`) using breakpoint-based class toggles. No media-query CSS is written.

### Iconography
Icons come from **Lucide React** (`lucide-react` dependency); components import named icons (e.g. `LayoutDashboard`, `FolderKanban`, `CheckSquare`) and render them as `<Icon size={...} className={...}>`. No icon font or SVG sprite is used.

### Animation convention
Custom keyframes (`fadeIn`, `slideUp`, `slideDown`, `float`, `glowPulse`) and animation names (`animate-fade-in`, `animate-slide-up`, `animate-pulse-slow`, `animate-spin-slow`, `animate-float`, `animate-glow-pulse`) are registered in `tailwind.config.js` and invoked via `animate-*` utilities. Transitions use the shared `--transition-*` CSS variables for consistent timing.

## Conventions and constraints observed

- **No CSS modules, SCSS, or styled-components.** All styling lives in `index.css` and inline Tailwind class strings in JSX.
- **Brand colors are always accessed via the `brand-*` scale**, never raw hex literals in components (except where gradients are explicitly authored in `index.css`).
- **Surface hierarchy is enforced through the `surface-*` scale**: `surface-900` for page background, `surface-800` for inputs/forms, `surface-700` for cards, `surface-600` for borders/dividers, `surface-400/500` for secondary text.
- **Interactive states follow a consistent pattern**: hover lifts via `-translate-y-0.5` or `-translate-y-1`, glow shadows (`shadow-glow`, `shadow-glow-sm`) on primary actions, and focus rings via `focus:ring-brand-500/60`.
- **Glassmorphism is a first-class primitive** exposed as `.glass` and `.glass-dark` component classes, used for overlays and translucent panels.
- **Z-index is centralized** through `--z-base`, `--z-dropdown`, `--z-modal`, `--z-toast`, `--z-tooltip` variables rather than ad-hoc numeric values scattered across components.
- **Dark mode toggle is not implemented.** Although `darkMode: 'class'` is configured, no component reads or writes a `dark` class on `<html>`; the app ships in a fixed dark theme.
- **Fonts are loaded externally** (Google Fonts link in `<head>`) and referenced via the `fontFamily` extension (`Inter` for sans, `JetBrains Mono` for mono).
- **Component composition over duplication**: shared UI patterns (buttons, cards, badges, nav items) are abstracted into `@layer components` classes in `index.css` and composed in JSX rather than reimplemented per feature.