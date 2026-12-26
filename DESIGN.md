# Linguafy Design System Specification (Refract)

Hallmark stamp: `Hallmark · shape: app screen · genre: atmospheric · theme: Refract (deal 3/3, seed linguafy-english-training-studio-e907·abf1f258·2026-12-16·r0)`

## 1. Visual Theme & Atmosphere

Linguafy is an English training studio built in the **Refract** aesthetic: sunlit plaster grounds, deep pool-blue ink, clear floating glass panels, and crisp water-and-glass optical caustics. The workspace avoids dark chrome, heavy drop shadows, and card-inside-card nesting. Calm plaster (`--color-paper`) holds the page while elevated studio panels (`--color-light` at 84% opacity) catch specular edge light (`--edge-light` paired with `--edge-rim`) and cast soft pool-blue shadows (`--shadow-card`, `--shadow-cast`).

- **Surface metaphor**: Sunlit white plaster paired with translucent optical glass and pool-refraction caustics.
- **Content discipline**: One primary workspace goal per module, tabular numerals for all telemetry and timers, sentence-case hierarchy without tracked uppercase eyebrows or middle-dot meta strings, and zero shadowed cards nested inside cards.
- **Entry stage**: A split welcome-and-auth canvas (`min-height: 100dvh`) where the left thesis and `.calibration-preview` sit on clean sunlit plaster and the right `.auth-panel` floats over `CausticCanvas`. Below `1024px` (`64rem`), the split stacks with `.mobile-brand` (`order: -2`) and `.auth-panel` (`order: -1`) brought directly above the fold.
- **Luminous Optical Caustic Canvas (`src/components/CausticCanvas.jsx`)**: Renders intersecting swimming-pool wave filaments using `--color-light` specular crests, translucent `--color-shade` aqua depth bands, and restrained edge dispersion (`--spec-3` aqua offsets and `--spec-1` warm cusps) fading smoothly toward `--color-paper` on the left so hero typography retains high contrast. Runs on smooth 12.6s to 15.8s coupled wave cycles, pauses via `IntersectionObserver` and `visibilitychange`, and draws a single calm static frame when `prefers-reduced-motion: reduce` is active.

## 2. Color Palette & Roles

All color values live exclusively as OKLCH tokens inside `:root` in `src/styles/tokens.css`. Stylesheets reference `var(--...)` or `color-mix(in oklab, ...)` and never declare literal color values outside `tokens.css` (canvas JS reads computed `:root` variables at runtime).

### Grounds, Rules & Ink
| Token | Value | Role |
| --- | --- | --- |
| `--color-paper` | `oklch(98.2% 0.006 95)` | Primary sunlit plaster background |
| `--color-paper-2` | `oklch(96.4% 0.006 95)` | Recessed `.surface-well`, passage panes, `.cpv-card`, empty states |
| `--color-paper-3` | `oklch(93.6% 0.008 95)` | Progress tracks, `.skeleton` shimmer base, disabled button surface |
| `--color-ink` | `oklch(23% 0.035 245)` | Primary pool-blue ink for headings and body copy |
| `--color-ink-2` | `oklch(36% 0.035 245)` | Secondary prose, labels, custom select chevrons, and navigation items |
| `--color-muted` | `oklch(50% 0.025 240)` | Captions, placeholders, axis labels, and locked/disabled states |
| `--color-rule` | `oklch(89.5% 0.008 230)` | Primary 1px borders, hairline dividers, and `.ruled-row` rules |
| `--color-rule-2` | `oklch(93.5% 0.006 230)` | Subtle structural dividers and `.metric-cell` rules |

### Accent & Focus
| Token | Value | Role |
| --- | --- | --- |
| `--color-accent` | `oklch(50% 0.12 234)` | Single primary accent (primary actions, progress fill, selected ring, brand prism) |
| `--color-accent-hi` | `oklch(44% 0.12 236)` | Hover accent and active navigation ink |
| `--color-accent-ink` | `oklch(99% 0.003 95)` | Ink on `--color-accent` surfaces |
| `--color-accent-soft` | `oklch(94% 0.025 220)` | Active `.rail-item`, selected `.option-tile`, `.speaker-tag`, user chat bubbles |
| `--color-focus` | `oklch(56% 0.14 234)` | Instant 2px `:focus-visible` outline (`outline-offset: 2px`) |

### Semantic States
| Token | Value | Role |
| --- | --- | --- |
| `--color-success` | `oklch(50% 0.12 150)` | Correct answers, mastery fills, diff additions |
| `--color-success-soft` | `oklch(94.5% 0.03 150)` | Strong heatmap cells, success banners and feedback |
| `--color-warning` | `oklch(48% 0.14 70)` | Average mastery, `.is-slow` pace state, and low-time exam timer |
| `--color-warning-soft` | `oklch(95% 0.035 80)` | Average heatmap cells, `.is-slow` stats, low-time `.timer-pill` |
| `--color-error` | `oklch(52% 0.19 27)` | Validation errors, `.is-over` pace state, diff deletions, critical timer |
| `--color-error-soft` | `oklch(94.5% 0.035 27)` | Weak heatmap cells, invalid fields, `.is-over` stats, error strips |

### Refract Light, Optics & Chrome Tokens
| Token | Value | Role |
| --- | --- | --- |
| `--color-light` | `oklch(99.7% 0.004 95)` | Clear glass surface base (`color-mix(..., 84%, transparent)`) and caustic cores |
| `--color-shade` | `oklch(86% 0.05 212)` | Ambient pool caustic reflection band |
| `--color-shade-2` | `oklch(74% 0.07 220)` | Interactive border hover highlight |
| `--spec-1`..`--spec-4` | `oklch(78% 0.15 32)` / `oklch(90% 0.15 105)` / `oklch(82% 0.13 175)` / `oklch(66% 0.15 270)` | Optical dispersion tints (`--spec-3` aqua + `--spec-1` warm cusp) for `CausticCanvas` and `.brand-mark` |
| `--edge-light` / `--edge-rim` | Specular top rim + 1px glass edge inset | Floating panel rim definition paired cleanly with `--shadow-card` or `--shadow-cast` |
| `--brand-mark-size` | `32px` | Base size for inline Refract prism `<svg>` mark (36px in `.welcome-brand`, 28px in `.rail-brand`) |
| `--select-chevron` | Encoded SVG chevron (`--color-ink-2`) | Custom select indicator paired with `appearance: none` and `.select-wrap` |

## 3. Typography Rules

Fonts are self-hosted variable WOFF2 subsets loaded in `src/styles/tokens.css` with `font-weight: 300 700` and `font-display: swap`:
- `/fonts/funnel-display-latin.woff2` and `/fonts/funnel-display-latin-ext.woff2` (`"Funnel Display"`)
- `/fonts/funnel-sans-latin.woff2` and `/fonts/funnel-sans-latin-ext.woff2` (`"Funnel Sans"`)

| Role | Token / Rule | Specification |
| --- | --- | --- |
| Display headings (`h1`, `h2`, `h3`) | `--font-display` | Funnel Display, weight `400` (`--display-weight`), `letter-spacing: -0.032em` (`--tracking-display`), `line-height: 1.05` (`1.2` for `h3`), `text-wrap: balance`, `font-synthesis: none` |
| Calibration card title | `.calibration-header` | Funnel Sans, `1.05rem` (`--text-sub`), weight `600`, paired with `0.875rem` (`--text-sm`) `--color-muted` subtitle |
| Body & UI controls | `--font-body` | Funnel Sans, weights `400` / `500` / `600`, `1rem` (`--text-md`), `line-height: 1.55`, `text-wrap: pretty` |
| Type scale | `--text-xs`..`--text-3xl` | `0.75rem`, `0.875rem`, `1rem`, `1.05rem` (`--text-sub`), `1.2rem`, `1.44rem`, `1.728rem`, `2.074rem` |
| Numeric telemetry | `.num`, `.metric-cell`, `.timer-pill`, `.placement-hud`, `.placement-stat`, `.mastery-meter` | `font-variant-numeric: tabular-nums` |
| Editorial constraints | Floor rules | No uppercase tracked eyebrows, no italic spans inside roman headings, no middle-dot (`·`) UI strings |

## 4. Component Stylings

- **Geometric Brand Mark (`.brand-mark`)**: Inline Refract prism `<svg>` styling (`.brand-mark__glass`, `.brand-mark__facet`, `.brand-mark__beam`, `.brand-mark__cusp`) sized by `--brand-mark-size` across `.welcome-brand`, `.mobile-brand`, and `.rail-brand`, reserving raster PNG icons in `public/` for browser favicons.
- **Buttons (`.btn`)**: Pill geometry (`--radius-pill`), `min-height: 44px` (`--control-h`), `min-width: 44px`, `flex-shrink: 0` on nested icons. Variants: `.btn--primary` (`--color-accent`), `.btn--clear` (translucent `--color-light` with `--edge-light` and `--edge-rim`), `.btn--ghost`. Disabled buttons (`.btn:disabled`, `.btn[aria-disabled="true"]`) render an unmistakable muted `--color-paper-3` surface, `--color-muted` ink, `1px solid var(--color-rule)` border, `box-shadow: none`, `opacity: 0.68`, and `cursor: not-allowed`.
- **Form Fields & Custom Selects (`.form-field`, `.select-wrap`, `.form-error`)**: Sentence-case label, `44px` minimum height, `--radius-inner` (`12px`), `appearance: none` on `<select>` with custom `--color-ink-2` chevron (`var(--select-chevron)` or `.select-wrap > svg` / `.select-wrap__icon`), and `[data-invalid="true"]` semantic error styling.
- **Segmented Pill Track (`.pill-tabs`, `.pill-tabs__thumb`, `.pill-tab`)**: Grid track (`display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; width: 100%;`) supporting 2-to-5 tabs with zero dead track space and an animated `.pill-tabs__thumb` positioned via `--tab-index` (`transform: translateX(calc(var(--tab-index, 0) * 100%))`). Non-interactive badge spans keep `cursor: default`.
- **Calibration Preview (`.calibration-preview`, `.calibration-header`, `.calibration-axes`, `.calibration-result`)**: Clear glass panel with crisp row-labeled `.calibration-axis` controls and a flat `.calibration-result` footer separated solely by a `1px solid var(--color-rule)` hairline divider (no nested card).
- **Level Selector (`.level-selector`)**: Symmetrical `2x2` grid (`repeat(2, minmax(0, 1fr))`) on both desktop and mobile with zero orphan row.
- **Navigation (`.side-rail`, `.rail-item`, `.topbar`, `.mobile-nav`)**: `44px` hit targets with `flex-shrink: 0` icons, soft `--color-accent-soft` active fill, `.rail-item__lock` badge on locked items, and a scrollbar-hidden snap-scrolling `.mobile-nav`.
- **Module Components**:
  - **Overview**: `.cpv-lanes` (equal-height `.cpv-lane` cards with `2.8em` header alignment via `.cpv-lane__head` / first-child `.ruled-row` so 2-line titles keep progress meters aligned), `.heatmap-grid` (`data-mastery="strong|average|weak|untested"`), `.recommendation-list`, `.panel-head` / `.ruled-row--header` flex-wrap headers with `flex: 1 1 200px` heading protection.
  - **Placement Test**: `.placement-intro` (`max-width: 1040px` balanced 2-column intro with `.placement-cpv-stack`, `.cpv-card` summaries, `2x2` `.level-selector` / `.confidence-row`, and non-wrapping baseline values on desktop), `.placement-stage` (`780px` focused question view), `.placement-hud` with `.placement-progress` (`scaleX(var(--progress))`) and `.placement-stat` (`cursor: default`, `.is-slow` warning, `.is-over` error), `.passage-pane`, `.dialogue-turns` / `.speaker-tag`, `.option-tile` (constant 1px border + 1px inset `--color-accent` ring for a visual 2px border, `--color-accent-soft` fill, bold text, crisp radio/check indicator, and instant `:focus-visible` ring), `.quiz-footer` / `.drill-footer` responsive action bars, `.results-summary` / `.results-zones` equal-height paired panels.
  - **Writing Studio**: `.writing-workbench`, `.score-trio`, `.diff-row` (`.diff-del` / `.diff-add`), `.suggestion-row`.
  - **Grammar Lab & Curriculum Studio (V2)**: `.drill-stage`, `.pillar-bar` (`max-width: 620px` balanced chip flow with `38px` visual pills expanded to `44px` hit areas), `.drill-options`, `.drill-footer`, `.feedback-strip` (`--success`, `--error`). V2 curriculum classes: `.v2-subnav` (recessed pill sub-navigation bar for `Topics`, `Weak mixer`, `Review & flags`, `Mistake cards`, `Level checks`, `History`), `.v2-banner` (hairline warning/info/success resume strip), `.topic-grid` (`repeat(auto-fill, minmax(260px, 1fr))`) of `.topic-card` tiles with `scaleX` `.topic-card__meter` / `.topic-card__fill`, `.lesson-stack` / `.lesson-stage`, and `.pool-grid` / `.pool-btn` (`available`, `passed`, `locked`). Interactive `QF-001` to `QF-011` formats: `.q-checkbox` (`.q-checkbox__box`), `.q-segment-grid` / `.q-segment-chip` (with error & correct highlight states), `.q-pair-list` / `.q-pair-row` (matching pair `<select>` rows), `.q-replacement-list` / `.q-replacement-block` / `.q-replacement-options` (inline paragraph segment choices), and `.q-token-arranged` / `.q-token-tray` / `.q-token-chip` (pill rearrangement with `36px`+ reorder/remove targets). Session modal: `.session-overlay` (`z-index: var(--z-modal)`, `backdrop-filter: blur(8px)`) and `.session-dialog` (`max-width: 780px`, `max-height: 92dvh`, `.session-stepper` / `.session-step`, `.flag-btn`, `.session-results`).
  - **Vocabulary**: `.vocab-stage`, `.word-display`, `.audio-btn` with animated `.audio-waves` bars during active speech synthesis, `.mastery-meter`.
  - **Exam Prep**: `.exam-workbench` (`min-width: 0` grid children and full-width `box-sizing: border-box` editor containers), `.timer-pill` + `.timer-ring` SVG progress ring (`stroke-dashoffset` transition + `--low` / `--critical` states), `.criteria-grid`.
  - **Roleplay**: `.studio-enter` flex column spacing (`gap: var(--space-lg)`) separating the scenario panel from `.chat-stage`, `.chat-thread` (`clamp(320px, 44dvh, 460px)` desktop cap keeping the composer above the fold), `.chat-bubble`, `.typing-dots` (3 pulsing dots while replying), borderless `.chat-composer` textarea with unified `.chat-composer:focus-within` ring, `.notes-drawer`.

## 5. Layout Principles

- **Viewport safety**: `html, body { overflow-x: clip; }` (never `hidden` or `100vw`). Full-height containers use `min-height: 100dvh`.
- **Desktop Welcome Fit**: `.welcome-grid` uses compact vertical padding (`padding-block: var(--space-lg)`) and `.auth-panel` uses `padding: var(--space-lg)` so both Sign in and Create account (with `2x2` `.level-selector`) fit cleanly inside `1440x900` without vertical overflow.
- **Spacing tokens**: Strict adherence to `--space-3xs` (`2px`) through `--space-4xl` (`144px`), `--container: 1440px`, `--gutter: 64px` (collapsing to `24px` at `<= 960px` and `16px` at `<= 640px`).
- **Workspace shell (`.app-shell`)**: Two-column CSS grid (`var(--rail-width) minmax(0, 1fr)` where `--rail-width: 248px`) with `.topbar` and centered `.workspace-canvas`.

## 6. Depth & Elevation

Refract separates elevation by shadow from hairline-bordered recessed surfaces so glass edges never clash with wide soft shadows:
1. **Ground (`--color-paper`)**: Sunlit plaster canvas (`z-index: 0`).
2. **Recessed Wells (`.surface-well`, `.passage-pane`, `.cpv-card`, `.dialogue-turns`, `.q-segment-grid`, `.q-replacement-block`, `.q-token-arranged`, `.empty-state`)**: `--color-paper-2` with `1px` `--color-rule-2` or `--color-rule` border and `box-shadow: none`.
3. **Floating Clear Surfaces (`.surface-panel`, `.calibration-preview`, `.word-display`, `.chat-composer`, `.btn--clear`)**: `color-mix(in oklab, var(--color-light) 84%, transparent)`, `backdrop-filter: blur(16px)`, `border: 0`, `--edge-light` + `--edge-rim`, and `--shadow-card`.
4. **High-Focus Glass & Modals (`.auth-panel`, `.session-dialog`, `.toast`)**: `border: 0`, `--edge-light` + `--edge-rim` + `--shadow-cast` (`.session-overlay` anchored at `--z-modal` with `38%` `--color-ink` backdrop and `blur(8px)`).
5. **Sticky Chrome (`.side-rail`, `.mobile-nav`)**: `--z-sticky` (`200`, only `.side-rail` uses `position: sticky; top: 0;`) and `--z-sticky-nav` (`300`).

## 7. Interaction & Motion

- **Allowed transitions**: Only `transform`, `opacity`, `clip-path`, `filter`, `stroke`, `stroke-dashoffset`, `background-color`, `border-color`, `box-shadow`, and `color` are animated. `transition: all` and animations of `width`, `height`, `top`, or `left` are strictly prohibited.
- **Timing & easing**: `--dur-micro: 120ms` for press/hover feedback, `--dur-exit: 160ms` for exits, `--dur-short: 220ms` for progress fills, segmented thumb slides, and `step-enter` cross-slides, `--dur-enter: 260ms` for `studio-enter` and `panel-reveal`, and `--dur-long: 420ms` for `.timer-ring` arc transitions, eased with `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`.
- **Authored Motion Classes**:
  - `.studio-enter` / `.studio-view`: vertical 10px + 3px blur optical arrival (`260ms var(--ease-out)`).
  - `.step-enter`: crisp 12px horizontal cross-slide (`220ms var(--ease-out)`) for Placement and Grammar steps.
  - `.panel-reveal` / `.feedback-strip`: subtle rise + scale reveal for scored AI results.
  - `.stagger-item`: sequential cell/row reveal capped at 8 items (`calc(min(var(--stagger-i, 0), 8) * 35ms)`, `animation-fill-mode: backwards`).
  - `.skeleton`: GPU-composited `::after` light refraction sweep (`transform: translateX(-100%)` to `translateX(100%)`).
  - `.typing-dots` and `.audio-waves`: subtle live feedback indicators during AI replies and speech synthesis.
- **Reduced motion**: `@media (prefers-reduced-motion: reduce)` cancels spatial motion, blur, shimmer sweeps, and infinite loops while preserving clear color, border, and selection state transitions.

## 8. Responsive Behavior

Breakpoints use `rem` units:
- **Wide Tablet (`max-width: 67.5rem` / `1080px`)**: `.welcome-grid` tightens horizontal padding and gap (`minmax(0, 1.1fr) minmax(320px, 424px)`) so the left thesis never squishes.
- **Tablet Stack (`max-width: 64rem` / `1024px`)**: `.welcome-grid` stacks to `1fr`; `.mobile-brand` (`order: -2`) and `.auth-panel` (`order: -1`) surface Sign in / Create account immediately above the fold ahead of `.welcome-thesis`.
- **Workspace Collapse (`max-width: 60rem` / `960px`)**:
  - `--gutter` reduces to `24px`.
  - `.app-shell` collapses to 1 column; `.side-rail` hides and `.mobile-nav` mounts as a scrollbar-free snap-scrolling bottom bar.
  - `.workspace-canvas` applies `padding-bottom: calc(var(--space-2xl) + var(--space-lg) + env(safe-area-inset-bottom, 0px))` (`88px` + safe area) so primary actions never hide behind `.mobile-nav`.
  - `.placement-intro`, `.cpv-lanes`, `.results-summary`, `.writing-workbench`, `.exam-workbench`, and `.chat-stage` stack to `1` column; `.heatmap-grid` shifts from `5` to `3` columns; `.v2-subnav` scrolls horizontally with hidden scrollbars and snap alignment; `.topic-grid` adapts cleanly (`minmax(220px, 1fr)`).
- **Mobile (`max-width: 40rem` / `640px`)**:
  - `--gutter` reduces to `16px`; `.surface-panel`, `.auth-panel`, `.calibration-preview`, and `.session-dialog` tighten padding to `var(--space-md)` (`16px`).
  - `.topbar` enables `flex-wrap: wrap` with `min-width: 0` groups, hides the redundant `.topbar__user` pill, and keeps module title, status/CEFR badge, and `Sign out` cleanly inside 320px to 640px without right-edge clipping.
  - `.pill-tabs` with 3 or more tabs switch from single-row columns to a `2`-column grid (`grid-template-columns: repeat(2, minmax(0, 1fr))`), hide `.pill-tabs__thumb`, and style active tabs directly with `--color-light` + `--shadow-card`.
  - `.quiz-footer`, `.drill-footer`, and primary-action `.ruled-row` footers stack `column-reverse` with full-width primary CTA buttons.
  - `.placement-hud` shifts to a clean 2-row grid where `.placement-progress` spans full width (`grid-column: 1 / -1; grid-row: 2; height: 6px;`).
  - `.calibration-axis` stacks label over chip group; `.topic-grid`, `.q-pair-row`, `.drill-options`, `.criteria-grid`, `.score-trio`, and `.metric-strip` stack to `1` column; `.heatmap-grid` shifts to `2` columns.

## 9. Agent Prompt Guide

When implementing or extending Linguafy UI components:
1. **Import only `src/styles/studio.css`** at the application entry; it brings in `tokens.css` and `base.css` in order.
2. **Never write literal colors or font-family strings** in component CSS or inline styles; reference `var(--color-*)`, `var(--font-*)`, and `var(--space-*)`.
3. **Never nest shadowed panels**: place `.ruled-list`, `.surface-well`, or `.calibration-result` inside `.surface-panel` / `.calibration-preview`, and keep `border: 0` on elevated shadow glass panels (`--edge-light` + `--edge-rim` handle edge definition).
4. **Animate progress bars via `--progress`** (`style={{ '--progress': ratio }}`), tabs via `--tab-index` / `.pill-tabs__thumb`, and staggers via `--stagger-i` / `.stagger-item`.
5. **Preserve 44px touch targets and semantic state attributes**: use `aria-current="page"`, `aria-pressed`, `aria-selected`, `aria-disabled="true"`, `data-mastery="strong|average|weak|untested"`, `data-pace="slow|over"`, `data-low="true"`, `data-critical="true"`, and `data-invalid="true"`.
