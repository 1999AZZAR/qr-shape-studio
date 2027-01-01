# QR Shape Studio: second-round UI/UX and visual-design audit

**Date:** 2027-01-02 · **Audited build:** live https://qr.glassgallery.my.id/ (`index-CwDVGo87.js`, `index-BiaYItlZ.css`), consistent with commit `335e338` (the live CSS lacks the working tree's new `@font-face`).

**Evidence tags.** **Obs** = reproduced on the live site. **Code** = read from source. **J** = design judgement.

**Method.** Headless Chromium 1200 (`playwright-core`) at 1440×900, 768×1024, 390×844 and 320×700, plus 1280×720 checks and emulated forced colours.

**Limits.**
- No real phones, cameras, screen readers, Safari or Firefox.
- The capture host substitutes fonts: Courier New → Liberation Mono, and the Helvetica Neue stack falls back to an Arial-compatible face (`fc-match Arial`: Liberation Sans). Screenshots do not show exactly what macOS or Windows users see.
- Timings come from a loaded 2-core ARM64 server (see P0-1).
- The working tree was being changed by someone else during this audit (uncommitted edits to `App.tsx`, `styles.css`, `svg.ts`, fonts, export code). Line numbers refer to `335e338`; search by selector or symbol. The working tree already self-hosts Plus Jakarta Sans 800.
- Screenshots: `/tmp/claude-1001/s/760548218392/scratchpad/` (session scratch, may be cleared).

## Verdict

The tool works like an engineering form wearing a print costume. The costume (cream paper, mono capitals, giant "01/02" numerals, column grid, dot texture, triple frames, red blocks) takes space and attention from the only thing that matters: the code, whether it scans, and getting the file. It is also the stock "AI editorial" look, so it reads as generic rather than crafted (J). Keep the ink-on-paper identity; carry it through precise output, proofing and typography, not ornament.

Fix real defects before restyling. Five are worse than any visual issue.

## 1. Critique

### 1.1 Defects that outrank styling

| ID | Finding | Evidence |
|---|---|---|
| D1 | **Doodle on the untouched default failed in 11 of 13 runs on a loaded host.** First-time runs ended "Couldn't get that one to scan" after about 20–22 s. The 2 successes took 7.0 and 9.4 s. | Obs. Load average 5–12 on 2 cores, beside an unrelated `node … doodle/engine` process using a full core for over 9 h. The search has a wall-clock budget (`src/core/doodle/generate.ts:13-18`), so this is **not** a general failure rate. That slow devices fail more often is an inference. The first audit saw 2 of 8 on this host. |
| D2 | **Classic gradients restart inside every module**, so the code looks like bevelled blue tiles, and this is what exports. | Obs (`x-grad.png`). Code: `gradientMarkup` (`src/core/qr/svg.ts:12-25`) sets no `gradientUnits`; Classic emits one element per module under a group fill, so each uses its own bounding box. Fluid is a single path and is not affected in the same way. |
| D3 | **Loading is styled as an error, and the stage collapses.** "Drawing… attempt 1 of 3" is red `.error-state` text. At 390 px the stage shrinks from 308 px to 38 px on Doodle failure and to about 20 px while drawing, and the text overflows its border. After failure the UI also says "Waiting for input" and "Nothing to check yet", although input exists. | Obs (`m-Doodle.png`, `d-Doodle-loading.png`, `m-emptycontent.png`). `src/App.tsx:1086, 1168-1172, 1205`. |
| D4 | **The sticky preview is a nested scroller.** At 1440×900 it holds 992 px of content in 866 px; with a poster, 1550 px. At 1280×720 it is 992 in 718. Export buttons scroll out of view inside it, and the `::before/::after` frames cut across the content below the first screenful. | Obs (`x-fail.png`, `d-drawer.png`). Code: `.preview-panel { min-height: 720px }` (`src/styles.css:494`) overrides the sticky `max-height` on short screens, and `.preview { min-height: 500px }` adds height; see also `:167-180, 787-789`. |
| D5 | **Forced colours: ECC, Fill style and Export background selections are invisible** (1 px border, same as unselected). | Obs (computed style). `.segmented button` outranks `[aria-pressed="true"]` (`src/styles.css:350-360, 1066`). |

### 1.2 Area by area

**Visual hierarchy**
- The 72 px wordmark is the largest object on desktop; the workspace starts at y=281. At 1440×900 the default QR spans y=497–945, so it is **cut off** on first view. At 1280×720 about half is visible. At 320×700 only 13 px of it shows. At 390×844 it fits (565–823). (Obs)
- Solid red marks every selected option: default Classic has six red slabs competing with the preview and the black Export buttons. Errors use a near-identical red (`#b21f24` vs `#9f171b`), so "selected" and "broken" look alike. (Obs, Code)
- "01 / Preview" and "02 / Settings" number two panels that are not steps. (J)

**Layout rhythm**
- Preview panel ends around one screen; settings run 1441 px (1813 px at 320). The left side becomes empty paper beside a long form. (Obs)
- Controls are one flat 20 px stack: content, ECC, shapes, colour, size and logo have equal weight. (Obs)
- Poster controls sit **below** the poster they change, inside the preview column. This is the main cause of D4. (Obs, Code)
- A Size error wraps to three lines and pushes the Margin input out of line with Size. (Obs, `d-sizeerr.png`)
- Sliders take about 107 px each, with the value stranded under the track. (Obs)
- Legends, section rules, panel frames and the background column lines produce four overlapping line systems. (J)

**Typography**
- Four near-identical small sizes: 12, 12.16, 12.48 and 12.8 px. (Obs)
- Mono capitals are used for labels, buttons, errors, status, upload, summary and eyebrows. Nothing is emphasised because everything is. (J)
- Three unrelated families: Plus Jakarta (title only, one element), Helvetica/Arial, Courier New. Only one is controlled by the app; Courier New is thin and wide where it exists and substituted elsewhere. Jakarta loads from Google with three weights at `335e338`. (Obs, Code `index.html:55-57`)

**Palette and contrast**
- Text passes: muted `#6d6258` is 5.08:1 on panels and 4.52:1 on the page. (Obs)
- Surfaces barely separate: page, panel and stage differ by 1.12:1, which is why heavy black borders were added. Hairlines are 1.74:1. (Obs, computed)
- The stage is cream around an off-white QR background, so the export boundary is nearly invisible. (Obs)

**Control density**
- Classic default has 43 buttons, **17 of them "?"**. With logo, gradient and poster: 57 buttons, 27 "?". The help marks form a second column louder than the labels. (Obs)

**Cards and panels**
- Each desktop panel has three concentric borders (`.panel`, `::before`, `::after`) that carry no information. (Obs)

**Variant switcher**
- Six text-only tiles ask the user to guess what "Fluid" or "Halftone" looks like. Subtitles in grey mono add reading, not recognition. (J)
- At 320 px it is 254 px tall with uneven rows and pushes the preview panel to y=383. (Obs)
- No hover state; the only `:hover` rule in the stylesheet is on `.upload-target`. (Code)

**Sticky preview**
- Desktop: D4. Mobile: the only sticky element is `.mobile-status` (48 px thumbnail and a word) inside the form. A 48 px QR cannot show the effect of a colour or shape change, and it has no Export. (Obs, `src/App.tsx:1360`)

**Forms**
- Inputs, segmented buttons, shape cards, upload and Reset all use the same 1 px ink box, so inputs and actions are indistinguishable. (Obs)
- Checkbox rows look like headings (mono capitals). (Obs)
- Size is a bare number with no presets. Helper paragraphs under art variants use "scan gate" and "QR modules". (Obs, Code `:1854-1927`)

**Buttons**
- Two equal black Export buttons with no primary. At 320 px they stack unevenly with a "?" beside the second. (Obs, `s-classic-fold.png`)
- Doodle toolbar mixes Shuffle, "?", Cancel, two exports and another "?". (Obs)
- "Export PNG" uses an "add image" icon. (Obs)

**Colour pickers**
- Native swatch in a 48 px box plus a full-width hex field: two large boxes per colour, no presets, no swap. Lowercase hex in Courier. (Obs)

**Help popovers**
- Behaviour is sound, but on desktop the ECC popover covers the M, Q and H options it explains and the Dot shape help button. On mobile it is a bottom sheet with no title or close control. (Obs, `d-help.png`, `m-help.png`)

**Poster controls and output**
- Hidden until scrolled; "Poster frame" legend plus a checkbox plus a note say the same thing three times. (Obs)
- **Wide cuts a 36-character headline** ("…new seasonal…") although the field allows 40. Stack and Circle fit the same copy. (Obs, `d-long-Wide.png`) No warning covers truncation. (Code: the `warnings` memo in `App.tsx`)
- Templates rely on translucent corner circles, an orphan rule, and a dot on a ring: filler shapes (J). Code `src/core/poster/index.ts:181-182, 242, 305-320`.

**Status and scan feedback**
- Square finder eyes in Classic show hairline seams between modules. (Obs, `x-grad.png`)
- The key verdict is 12 px mono under the stage, off-screen at 1440×900. (Obs)
- "Scans ✓" overstates a software decode; the help text says so, the badge does not. (J)
- With light grey foreground the advice says "choose Square or Rounded dots and Square eyes" when those are already selected; the real cause, "Low contrast (1.3:1)", is listed last, and "Reset colours" sits between them. (Obs, `x-fail.png`, `src/App.tsx:910`)
- **Export confirmation is effectively invisible:** after Export SVG at 1440×900, "SVG downloaded." appears at y=1049, 624 px below the button and outside the viewport. (Obs)

**Microcopy**
- "Workspace / QR Generator", "Live output", "Configuration"-style scaffolding and "33 x 33 modules" as the panel headline are noise. (J)
- "A QR is ready — wrap it in a poster frame and call to action." is not a sentence a person would say. (Code `:1331`)
- The same blocked-export error is printed twice (under the buttons and on the stage), and an empty state a third time. (Obs)

**Mobile**
- Order is title, six tiles, preview, poster, source, then settings, with a static SEO section after. Editing content means scrolling past the result and losing it. Page height is 4124 px at 390 and 5500 px with logo, gradient and poster on. (Obs)

## 2. Art direction: "Proof sheet"

A print shop's proofing table: one large specimen on white stock, quiet controls beside it, one status stamp. Craft shows in alignment, real previews and exact values (J). Lower visual complexity has been associated with better first aesthetic impressions (Tuch et al., 2012), and perceived aesthetics with perceived usability (Tractinsky et al., 2000). Neither study validates the specific values below.

### 2.1 Colour tokens (contrast computed)

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--paper` | `#f2efe8` | page; flat, no texture | — |
| `--sheet` | `#fbfaf6` | panels, inputs | — |
| `--sunk` | `#e9e5dc` | stage surround, segmented track | — |
| `--ink` | `#1c1a17` | text, primary button | 16.6 on sheet, 13.8 on sunk |
| `--ink-2` | `#57514a` | secondary text | 7.5 on sheet, 6.2 on sunk |
| `--rule` | `#d6d0c4` | decorative dividers only | not for control edges |
| `--control` | `#857d71` | input and control borders | 3.89 on sheet, 3.54 on paper |
| `--signal` | `#b3261e` | errors and brand mark only | 6.26 on sheet |
| `--focus` | `#1457a8` | focus ring | 6.8 on sheet |
| `--ok` / `--ok-tint` | `#17603a` / `#e2efe6` | pass | 6.4 |
| `--warn` / `--warn-tint` | `#7a4d00` / `#f8ecd0` | warnings | 6.2 |

Selection becomes **ink, not red**: 2 px ink border, sheet fill, and a small check or inset bar. Red then means one thing. `--focus` on `--ink` is only 2.45:1, so always use `outline-offset: 2px` so the ring sits on sheet or paper. Reduce yellow to the poster output only.

### 2.2 Type

| Role | Font | Size/line, weight |
|---|---|---|
| Wordmark | Plus Jakarta Sans 800, self-hosted | 20/24 |
| Section title | same | 16/24 |
| Body, inputs | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | 16/24, 400 |
| Labels, buttons | system UI, **sentence case**, no tracking | 14/20, 600 |
| Hints, errors | system UI | 13/18, 400 |
| Values (hex, px, modules) | `ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace` | 13/18 |

No new font bytes. Delete Courier New, Helvetica Neue and the 12.16/12.48/12.8 px sizes. Minimum 12 px.

### 2.3 Space, shape, depth

- Spacing: 4, 8, 12, 16, 24, 32. Label to control 8; field to field 16; section to section 32.
- Radius: 4 controls, 8 panels and stage, 999 status pill. QR output is untouched.
- Borders: 1 px. One border per container; no pseudo-element frames.
- Shadow: none on panels. One soft shadow on the specimen (`0 1px 2px #1c1a171f, 0 8px 24px #1c1a1714`) to show the export edge, and one on popovers and the mobile dock.

### 2.4 Motion

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 100 ms | hover, press |
| `--dur-base` | 160 ms | selection, disclosure |
| `--dur-slow` | 240 ms | stage cross-fade, sheet |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | enter |
| `--ease-in` | `cubic-bezier(.4,0,1,1)` | exit |

### 2.5 Icons and states

- Lucide only, 16 px in buttons, 1.75 stroke. `Download` for both exports (or one "Download" group labelled SVG and PNG). `CircleHelp` replaces the typed "?". No emoji warning glyph; use `TriangleAlert`.

| State | Treatment |
|---|---|
| Hover | border → ink, 100 ms; pointer devices only |
| Pressed | translateY(1px) |
| Selected | 2 px ink border + mark |
| Focus | 2 px `--focus`, 2 px offset |
| Disabled | `--ink-2` text on `--sunk`, reason visible; not opacity alone |
| Error | signal border + message + icon |
| Busy | neutral text and progress; never signal colour |

## 3. Layout and information architecture

### Desktop (≥981 px)

```
┌ QR Shape Studio ──────────────────────────────── How it works ┐  56 px
├ [thumb Classic][Fluid][Pixel][Halftone][Doodle][Icons] ──────┤  72 px
│  STAGE (sticky, no inner scroll)        │ Content             │
│  status pill · 33×33 · 1024 px          │ Style               │
│  ┌──── specimen, fits viewport ────┐    │ Colour              │
│  └─────────────────────────────────┘    │ Logo / Image        │
│  [ Download SVG ] [ PNG ]  confirmation │ Frame (poster)   ▸  │
│                                         │ Output           ▸  │
└─────────────────────────────────────────┴─────────────────────┘
```

- Columns `minmax(0,1fr) 400px`, max width 1280.
- Specimen size: `min(100%, calc(100dvh - 340px))`, never below 240 px. Budget: header 56, selector 72, two 16 px gaps, stage padding 48, status row 32, buttons 44, confirmation 20, three 12 px gaps = 340. Posters use the same height limit with their own ratio.
- The stage holds only result, status, reason, export and confirmation. Poster controls and SVG source move to the settings column.

### Settings groups and disclosure

| Group | Always visible | Disclosed |
|---|---|---|
| Content | text, "Encodes:" | — |
| Style | dot and eye shape; eye style; detail or photo strength; message; ink | custom path and ViewBox |
| Colour | foreground, background, presets, swap | gradient, separate eye colour, transparency |
| Logo / Image | upload | size, clear space, plate; contrast, invert |
| Frame | template choice: None, Stack, Wide, Circle | copy and poster colours when not None |
| Output | summary "1024 px · margin 4 · ECC H" | size presets and custom, margin, ECC, SVG source |

Rules: a group containing an invalid field or the cause of a scan failure opens itself and shows a count on its header; its state survives variant changes. For Pixel and Halftone, Image comes directly after Content.

### Mobile (≤980 px)

1. 48 px header, no eyebrow.
2. Variant: 3×2 thumbnail tiles, names only, about 128 px total.
3. Specimen at full content width.
4. Settings as the groups above (same DOM order as today: preview, then settings).
5. **Fixed bottom dock**: 56 px live thumbnail (tap to enlarge), status words, Download. Shown only when the specimen is off-screen. Add `scroll-padding-bottom` and safe-area padding so focused fields are never covered. Remove `.mobile-status`.
6. About text stays after the tool, collapsed into a `details` or left as plain page content for search.

## 4. Component specifications

| Component | Now | Specification |
|---|---|---|
| Variant selector | text tiles, red fill | Tiles with a real rendered thumbnail (static SVG, about 48 px) and name; one-line description only for the selected one. Keep `aria-pressed`. |
| Panels | triple frames, numerals | One 1 px `--rule` border, 24 px padding, radius 8. `h2` in sentence case, no numbers. |
| Fields | label, "?", box | Label left, value or count right, control, then hint or error. Errors sentence case, reserve no shift across paired fields (align grid rows with `grid-template-rows: subgrid`). |
| Segmented | separate boxes, two-line | Single `--sunk` track, selected segment on `--sheet` with ink border. One line ("Q 25%"). 44 px. |
| Shape options | generic squares | 44 px tiles showing a 3×3 sample from the real renderer. Five in one row at 400 px; no orphan row. |
| Swatches / colour | native box + wide hex | 32 px swatch inside a 44 px target, hex 9ch beside it; 5–6 presets known to pass; swap button; contrast ratio shown next to the pair. |
| Uploads | dashed box + thumbnail box + wide Remove | One drop zone that becomes a row: thumbnail, file name, Replace, Remove. Accept drag-and-drop. Keep the focusable hidden input. |
| Help | 17–27 "?" | Keep triggers for Error correction, Margin, Scan check, Detail and Message. Move the rest into one-line hints or drop them where the label is self-evident. Popover opens beside the column, has a title; mobile sheet has a close button. |
| Preview frame | cream box, fixed 500 px | `--sunk` surround, specimen with shadow, checkerboard only for transparency. Height is identical in idle, busy, empty and error. |
| Toolbar | 3–6 mixed buttons | Below the specimen: primary "Download SVG", secondary "PNG". Shuffle and Cancel sit on the stage for art variants only. |
| Scan report | mono text below stage | Pill above the specimen: "Checking", "Passed scan test", "Won't scan". On fail: **the likeliest cause first**, one action that fixes it, then other warnings. Never suggest a setting already in use. Footnote once: "Software test. Try your phone before printing." |
| Poster controls | below the poster | "Frame" group in settings with template thumbnails. Fit headline by reducing size before truncating; warn when text is cut. Remove corner circles, orphan rule and ring dot; build with type, margins and one accent band. |
| Code drawer | `details` + floating "?" | Under Output. Label "View SVG code", add Copy. Remove the help. |
| Export feedback | off-screen line | Button reads "Saved ✓" for 2 s and the line below it names the file. Keep the `role="status"` text. |
| Empty | text + button | Dashed specimen outline with "Add a photo to start", one button, drop target. No "Waiting for input" or "Nothing to check yet" rows. |
| Loading | red text, collapsed box | Keep the previous specimen dimmed, or a static skeleton grid; neutral text "Drawing, attempt 1 of 3", determinate 3-step bar, elapsed seconds, Cancel in place. |
| Error | red text centred | Same footprint: short title, cause, next action ("Shuffle", "Use Icons instead"). Print it once. |

### Microcopy

| Replace | With |
|---|---|
| Live output / 33 x 33 modules | status pill; "33×33 · 1024 px" as small meta |
| Scans ✓ | Passed scan test |
| Export is blocked: the scan check failed. | Fix contrast to download. |
| Couldn't get that one to scan. Shuffle to try again. | Couldn't draw a readable version. Try again, or use Icons. |
| A QR is ready — wrap it in a poster… | remove |
| The scan gate verifies… | remove |
| Coloured / Transparent | Solid colour / Transparent |

## 5. Motion, perceived performance, polish

1. **Never blank the stage.** Keep the last good specimen while regenerating; cross-fade over 240 ms. Show a busy hint only after 150 ms.
2. **Doodle:** reliability first (P0-1). Then preview the best candidate so far, and start the worker on hover or focus of the Doodle tile.
3. Batch colour-drag renders with `requestAnimationFrame`; debounce the scan check separately so the preview never waits for it. Show "Checking" only after 200 ms to stop badge flicker.
4. Disclosure: animate `grid-template-rows: 0fr → 1fr`, 160 ms.
5. Status pill: colour and icon change together; no bounce, no confetti.
6. Add hover and pressed states under `@media (hover:hover)`.
7. Keep `font-display: swap` and preload the one font file.
8. Under `prefers-reduced-motion: reduce`, swap instantly (existing rule, `src/styles.css:858`).

## 6. Accessibility preservation

A restyle must not lose these:

- Sentence-case visual labels with unchanged accessible names; fieldsets with legends; `aria-pressed` on every choice.
- `aria-disabled` Export with `aria-describedby` reason, and handlers that return early.
- One debounced live region (`useAnnouncement`); keep the stage's `aria-busy`.
- Focus hand-off when Cancel, Remove or Reset unmounts; `preventDefault` on form submit; input value reset after upload.
- Real (visually hidden) file inputs with `:focus-within`.
- 44 px targets, 3:1 control borders, visible focus, zoom enabled, skip link.
- Forced colours: `[aria-pressed="true"]` must outrank component borders, and shape samples need `forced-color-adjust`.
- Status must combine text, icon and colour.
- Thumbnails are decorative (`alt=""`); the tile text names the variant.
- The bottom dock must not obscure focus (WCAG 2.4.11) and must not duplicate live announcements.

## 7. Implementation checklist

### P0: defects

| # | Change | Files | Acceptance |
|---|---|---|---|
| P0-1 | Make default Doodle reliable: measure on an idle machine, then scale budget by attempts or candidates rather than wall-clock alone, and keep a readable fallback | `src/core/doodle/generate.ts` | On an idle host and at 4× CPU throttle, 20 of 20 default runs produce a passing result; record median time. |
| P0-2 | One gradient across the whole code: `gradientUnits="userSpaceOnUse"` with coordinates in each renderer's drawing units (Classic pixels; Fluid's scaled group uses module units) | `src/core/qr/svg.ts`, `src/core/qr/fluid.ts`, `src/core/poster/index.ts` | Exported SVG, PNG and poster show one continuous linear and radial ramp; finder colour matches; scan tests pass. |
| P0-3 | Stable neutral stage for busy, empty and error | `src/App.tsx`, `src/styles.css` | At 390 px the stage height differs by 0 px across idle, busy, empty, error; no text crosses a border; busy text is not signal colour; no "Waiting for input" when content exists. |
| P0-4 | Remove the nested scroller: drop `min-height: 720px` on `.preview-panel` and `min-height: 500px` on `.preview`, fit specimen to viewport, move poster controls and SVG source out of the preview | `src/App.tsx`, `src/styles.css` | At 1440×900 and 1280×720 the preview panel has `scrollHeight <= clientHeight`; specimen and Download are fully visible once the panel is stuck, poster on or off. |
| P0-5 | Forced-colour selection | `src/styles.css` | Every `aria-pressed="true"` element differs visibly from its siblings under `forcedColors: active`. |

### P1: hierarchy and workflow

| # | Change | Files | Acceptance |
|---|---|---|---|
| P1-1 | Tokens and type from section 2; remove frames, textures, numerals | `src/styles.css`, `index.html` | No Courier New or Helvetica Neue; at most five UI text sizes; computed text ≥4.5:1, control borders ≥3:1. |
| P1-2 | Compact header and thumbnail variant selector | `src/App.tsx`, `src/styles.css` | Specimen top ≤260 px at 1440×900 and 1280×720, with specimen and Download fully visible on load; selector ≤140 px tall at 320. |
| P1-3 | Grouped settings with disclosure; split settings into components | `src/App.tsx`, `src/components/` | Classic default settings ≤1 viewport at 1440×900; a blocking error is never inside a closed group. |
| P1-4 | Cause-first scan report | `src/App.tsx` | For low contrast, contrast is named first and one click fixes it; advice never names the current selection. |
| P1-5 | Visible export confirmation, one primary | `src/App.tsx`, `src/styles.css` | Confirmation is inside the viewport after every download; failure is reported in the same place. |
| P1-6 | Reduce help triggers | `src/help/content.ts`, `src/components/FieldHead.tsx` | ≤6 visible triggers in any state; tests updated. |
| P1-7 | Mobile dock | `src/App.tsx`, `src/styles.css` | Editing any field at 390 px shows current thumbnail, status and Download; focused control never under the dock. |
| P1-8 | Poster text fitting and quieter templates | `src/core/poster/index.ts` | 40/80/48-character copy renders without ellipsis in all templates, or a visible warning appears. |

### P2: polish

| # | Change | Files | Acceptance |
|---|---|---|---|
| P2-1 | Motion tokens, hover, pressed, disclosure | `src/styles.css` | States present on all controls; none move under reduced motion. |
| P2-2 | Colour presets, swap, contrast readout | `src/components/ColorField.tsx` | Every preset passes the scan check with default content. |
| P2-3 | Upload row and drag-and-drop | `src/App.tsx` | Keyboard path unchanged; drop replaces the file. |
| P2-4 | Microcopy and icons | `src/App.tsx`, `src/help/content.ts` | Table in section 4 applied; one spelling convention. |
| P2-5 | Size presets 512, 1024, 2048, custom | `src/components/SizeField.tsx` | Invalid custom value still blocks export. |
| P2-6 | Classic finder eyes as single paths (hairline seams visible between eye modules) | `src/core/qr/svg.ts` | No seams in square eyes at 100% and 200% zoom. |

### Remove

- Body column lines and dot texture.
- `.panel::before/::after`.
- "01" and "02", "Workspace / QR Generator", "Live output".
- Mono capitals on labels, buttons and errors.
- Solid red selection fills.
- Module count as a headline.
- Most "?" triggers and the three helper paragraphs about implementation.
- Poster corner circles, rule and ring dot.
- `.mobile-status`.
- Do **not** add in their place: gradient hero, glassmorphism, card grids of features, pill-shaped everything, emoji, or entrance animations.

Rough order: P0-2, P0-5 and P0-3 are small and independent. P0-4 should be done with P1-3 so poster controls move once.

## References

Tractinsky, N., Katz, A. S., & Ikar, D. (2000). What is beautiful is usable. *Interacting with Computers, 13*(2), 127–145. https://doi.org/10.1016/S0953-5438(00)00031-X

Tuch, A. N., Presslaber, E. E., Stöcklin, M., Opwis, K., & Bargas-Avila, J. A. (2012). The role of visual complexity and prototypicality regarding first impression of websites: Working towards understanding aesthetic judgments. *International Journal of Human-Computer Studies, 70*(11), 794–811. https://doi.org/10.1016/j.ijhcs.2012.06.003

World Wide Web Consortium. (2024, December 12). *Web Content Accessibility Guidelines (WCAG) 2.2*. https://www.w3.org/TR/WCAG22/

Both papers were checked through search listings and abstracts, not read in full. Journal quartiles were not verified.
