# Promptimizer Design Brief

## Purpose & Audience
- **Audience:** Developers, researchers, and power users rewriting rough prompts for Claude, GPT, Gemini, or local LLMs.
- **Main action:** Paste raw prompt → select techniques/target model → Optimize → inspect diff or Test Bench → copy or save.
- **Priority information:** Raw prompt input, technique toggles, optimized output, status/engine chip, and diff/test comparison.
- **Omit:** Accounts, multi-model arenas, decorative dashboards, or bespoke theme engines.

## Token Source & Appearance System
- **Library:** `OptiLabResearch/web-themes` v1.1.1 vendored from `dist/` into `public/vendor/` (`web-themes-init.js`, `web-themes.min.css`, `web-themes-element.js`, plus license and third-party notices).
- **Namespace:** `promptimizer` (`localStorage` key `promptimizer:preferences`).
- **Defaults:** `theme: default`, `mode: system`, `style: modern`.
- **Available options:** 7 WCAG-audited themes (`default`, `graphite`, `paper`, `nordic`, `forest`, `pastel`, `high-contrast`), 3 modes (`light`, `dark`, `system`), 4 styles (`modern`, `minimal`, `editorial`, `soft`).
- **Semantic mapping:** Promptimizer aliases (`--bg`, `--panel`, `--panel-inset`, `--control`, `--control-alt`, `--text`, `--text-soft`, `--text-mid`, `--text-mut`, `--line`, `--border`, `--border-hover`, `--accent`, `--accent-deep`, `--accent-tint`, `--success-*`) delegate directly to `--wt-*` tokens.
- **Dark mode selector:** Uses `html[data-resolved-mode="dark"]` (set synchronously by `web-themes-init.js` for FOUC prevention and CSP compatibility) instead of a bespoke `html[data-theme="dark"]` toggle.

## Typography, Spacing & Breakpoints
- **Fonts:** `Instrument Sans` (UI) and `JetBrains Mono` (code/diff/counters) with system fallbacks (`var(--wt-font-sans)`, `var(--wt-font-mono)`).
- **Controls:** Single-row topbar with brand mark, engine status chip, Guide/Library/History/API buttons, and `<wt-appearance-picker show-label namespace="promptimizer">`.
- **Mobile (`<= 900px` / `<= 375px`):** Collapses topbar actions into the hamburger menu drawer (`.mobile-menu-drawer`) containing navigation links and an embedded `<wt-appearance-picker show-label namespace="promptimizer">`.

## Accessibility & States
- Visible `:focus-visible` outline (`2px solid var(--accent)`).
- `prefers-reduced-motion: reduce` respected in both app CSS and `web-themes`.
- Status chips include text labels (`● ready`, error text, busy state) — never color-only.
- Keyboard: menu drawer and modals close cleanly via `Escape` and close buttons; `<wt-appearance-picker>` supports keyboard navigation and ARIA roles natively.
