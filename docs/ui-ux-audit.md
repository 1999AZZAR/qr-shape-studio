# QR Shape Studio: UI/UX audit

**Date:** 2027-01-01 · **Commit:** `dbe6fc1` · **Target:** https://qr.glassgallery.my.id/ (asset hashes match the local `dist/`)

## Method and limits

- Source review of `src/App.tsx`, `src/styles.css`, `src/hooks/useScanGate.ts`, `index.html`, and `src/core/{doodle/generate,doodle/worker,scan/*,poster,qr/types,qr/validator}.ts`. Other `src/core` files (QR renderers, qart, halftone, doodle engine) were only searched or exercised through the live UI.
- Headless Chromium 1200 through `playwright-core` on the live site at 390×844, 768×1024 and 1440×900: screenshots, DOM measurements, accessibility snapshots, Tab-order recording, timing.
- **Obs** = reproduced live. **Code** = inferred from source, not reproduced.
- Not tested: real phones or cameras, screen readers (only the accessibility tree), Safari, Firefox. Timings come from a headless ARM64 server, so treat them as relative.
- Screenshots are in `/tmp/claude-1001/s/122312863745/scratchpad/shots/`. That is session scratch space and may be cleared.

## Summary

The base is sound: no horizontal overflow, measured text passes 4.5:1, buttons are at least 44 px, and export is gated on a scan check. The main problems are that image and logo upload cannot be reached by keyboard, Doodle can fail on the default input after about 17 s, poster text is hidden or clipped with longer copy, and an invalid Size still exports in four of six variants.

| Severity | Count |
|---|---|
| P0 blocker | 1 |
| P1 high | 7 |
| P2 medium | 12 |
| P3 nice-to-have | 7 |

## P0

### P0-1. Uploads are unreachable by keyboard (Obs)
- **Evidence:** In Pixel Art, Tab goes from Content straight to the Detail buttons. The file input is `display:none` and its label is not focusable (`tabIndex -1`).
- **Where:** `src/styles.css:61`; `src/App.tsx:1060-1069` (logo), `src/App.tsx:1147-1156` (image).
- **Impact:** Keyboard-only users cannot use Pixel Art or Halftone at all, or add a logo. Fails WCAG 2.1.1 Keyboard (A).
- **Fix:** Hide the input visually (1 px, `clip-path`, `opacity:0`) instead of `display:none`, and style `.upload-target:focus-within`.

## P1

### P1-1. Doodle can fail on the untouched default input (Obs)
- **Evidence:** 2 of 8 timed first-time renders of `https://glassgallery.my.id` ended in "Couldn't get that one to scan. Shuffle to try again, or use a shorter message." after 17.5 s and 17.8 s. Successful first renders took 6.7-17.8 s; Shuffle took 6.9-7.7 s. Screenshot: `/tmp/claude-1001/s/122312863745/scratchpad/shots/doodle-fail.png`.
- **Where:** `src/core/doodle/generate.ts:13-18` (budgets, 3 rounds), `:206-246`.
- **Impact:** A first-time user can wait 17 s and get an error about a message they never typed.
- **Fix:** Show progress ("Attempt 2 of 3") and a Cancel button. Retry with a fresh seed before failing. Fall back to a known-scannable layout, or offer "Use Classic instead". Do not mention the message when it is the default.

### P1-2. Poster text is hidden or cut with realistic copy (Obs)
- **Evidence:** With a long headline, subtitle and footer, all three templates break, while the badge still says "Scans ✓":
  - Stack: the subtitle disappears under the QR plate (`/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-long-Stack.png`).
  - Wide: the footer stops at "…at the code to" with no ellipsis (`/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-long-Wide.png`).
  - Circle: the headline overlaps the disc and ring, and the footer runs off the bottom (`/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-long-Circle.png`).
- **Where:** `src/core/poster/index.ts:146-190` (fixed `qrY`), `:228-250` (`footerLines.slice(0, 1)`), `:252-282` (fixed `baseY`).
- **Impact:** Users can export and print a broken poster.
- **Fix:** Lay out top to bottom (place the QR after the measured text, grow the height or shrink the type). Add `maxLength` with a counter to the three inputs. Keep the ellipsis when dropping lines.

### P1-3. Invalid Size still exports in Pixel, Halftone, Doodle and Icons (Obs)
- **Evidence:** Empty, 50 and 99999 all show "Scans ✓" with export enabled. Empty gives `width="NaN"` and console errors. In all four, PNG export at empty and at 99999 downloads a **0-byte file**; 50 is accepted although the minimum is 128. Classic blocks all three.
- **Where:** `src/App.tsx:1250, 1320` (inputs), `:630-694`, `:116-135` (`downloadPng` has no error path); `src/core/scan/check.ts` (`withSize` replaces the size before checking).
- **Impact:** Silent, unusable downloads.
- **Fix:** Validate and clamp once for all variants (128-4096), show the message under the field, set `canExport=false` while invalid, and report a failed rasterisation. Consider presets (512 / 1024 / 2048).

### P1-4. Enter reloads the page in Pixel Art and Halftone and loses all work (Obs)
- **Evidence:** In both variants, Content set to `https://enter-test.example`, Enter pressed in Size: the URL became `/?` and the content reset to the default.
- **Where:** `src/App.tsx:808` (`<form>` without `onSubmit`). With a single text or number field, the browser submits implicitly.
- **Fix:** `onSubmit={(e) => e.preventDefault()}`.

### P1-5. Pinch zoom is disabled (Obs: live meta tag)
- **Where:** `index.html:5` (`maximum-scale=1.0, user-scalable=0`).
- **Impact:** Low-vision users cannot enlarge 10.5-12 px labels on browsers that honour it. Fails WCAG 1.4.4 Resize Text (AA).
- **Fix:** `width=device-width, initial-scale=1`.

### P1-6. The preview is not visible while editing, and on small screens the visual order differs from the focus order (Obs)
- **Evidence:** At 390 px the preview is at y=354 and the variant switcher at y=936, below the first screen (`/tmp/claude-1001/s/122312863745/scratchpad/shots/fold-390.png`). Tab visits Variant (y=936) and the whole form before the Export buttons shown above it. When the Foreground field is in view, the preview is about 800 px above the viewport. At 1440×900 with default Classic, only about 118 px of the preview stays in view at the bottom of the page; with logo or poster controls open the form is longer and the preview scrolls out of view entirely.
- **Where:** `src/styles.css:125-131, 659-665` (`column-reverse`).
- **Impact:** Users change a colour and cannot see the result. Export appears before there is anything to configure. Risks WCAG 2.4.3 Focus Order.
- **Fix:** Desktop: `position: sticky; top: 16px` on `.preview-panel`. Mobile: put the variant switcher first in both DOM and view, use a compact sticky preview or a sticky bottom bar (thumbnail, status, Export), and drop `column-reverse`.

### P1-7. Leaving Doodle or Icons throws the artwork away (Obs)
- **Evidence:** Doodle → Classic → Doodle starts drawing again and produces a different result.
- **Where:** `src/App.tsx:576-610` (the effect depends on `variant` and always regenerates).
- **Impact:** A design the user liked after several shuffles is lost, with no undo, and costs another 7-18 s.
- **Fix:** Cache results by look, content, message and shuffle count, and reuse them on return. Add a "Previous" button or a small history.

## P2

### P2-1. Poster preview is clipped at 390 px (Obs)
The 306×404 frame sits in a 308×308 container with `overflow:hidden`; about 73 px of the Stack poster, including the footer, is cut (`/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-stack-390.png`). `src/styles.css:529-539, 684-687`. **Fix:** remove the square `aspect-ratio` from `.preview` when a poster is shown and let the frame ratio set the height.

### P2-2. Developer-facing, misleading and red "errors" (Obs)
- "data must be a non-empty string", "export.size must be an integer…", "dot.custom.path must contain SVG path data only" (`src/core/qr/validator.ts`).
- Icons says "too long to **doodle**" (`src/core/doodle/generate.ts:197-201`).
- Before any upload, Pixel and Halftone show a red `role="alert"` (`src/App.tsx:472, 1484`, `/tmp/claude-1001/s/122312863745/scratchpad/shots/v-PixelArt-1440.png`).
- An invalid field replaces the whole preview.

**Fix:** write user copy ("Enter a link or text"), put field errors beside the field, keep the last good preview, and show a neutral empty state with its own "Upload image" button and `role="status"`.

### P2-3. Clicking the active variant while an error shows blanks the preview (Obs)
Empty Content, then click Classic: the message vanishes and the box stays empty (`/tmp/claude-1001/s/122312863745/scratchpad/shots/empty-reclick.png`). `src/App.tsx:822-825` clears the error, but no effect re-runs. **Fix:** return early when `option.value === variant`.

### P2-4. The same input encodes differently between variants (Obs)
`example.com` decodes as `example.com` in Classic and `HTTPS://EXAMPLE.COM` in Doodle. Only the art variants call `normalizeQRText` (`src/core/doodle/generate.ts:37`). **Fix:** normalise once for all variants and show "Encodes: https://example.com" under Content.

### P2-5. Scan status does not say what was checked or how to recover (Obs; poster part Code)
- The failure text is always "adjust colors, logo or quiet zone", which does not fit Pixel, Halftone, Doodle or Icons.
- Disabled Export buttons carry no reason, and on long pages the badge is far from the control that caused the failure.
- Logo size 32% with clear space 80% fails the check; the sliders allow it with no hint (`src/App.tsx:1082-1100`).
- With a poster on, `scanSvg` is still the bare QR (`src/App.tsx:696-716`), so "Scans ✓" does not test the exported poster, despite the note saying it does (`:1418`).

**Fix:** per-variant advice with a one-click "Reset colours"; a reason next to the buttons (`aria-describedby`); scan the composed poster.

### P2-6. Long generation: weak progress, lost focus, weak announcements (focus Obs; announcements Code)
"Drawing…" appears in the heading, the overlay and the badge ("Checking scan…") at once, with no progress or cancel. Shuffle disables itself and focus drops to `<body>`. The `role="status"` nodes are inserted already filled, which screen readers may not announce. `src/App.tsx:1449-1458, 1488-1503`. Relates to WCAG 4.1.3 Status Messages (AA). **Fix:** one persistent live region, `aria-disabled` on Shuffle instead of `disabled`, a spinner with elapsed or attempt count, and Cancel.

### P2-7. Focus indicator is faint (Obs)
The 3 px ring is red at 28% alpha: about 1.6:1 against the panel and preview backgrounds, below 3:1 (WCAG 1.4.11; weakens 2.4.7 Focus Visible). On the selected (red) button the border does not change, so only the faint ring remains (`/tmp/claude-1001/s/122312863745/scratchpad/shots/focus-variant-active.png`). `src/styles.css:240-247`. **Fix:** solid `outline: 3px solid var(--color-secondary)`.

### P2-8. Fieldset legends collide with their controls (Obs)
"Variant", "Detail", "Dot shape", "Paint style" and others touch the buttons below with no gap, because `<legend>` is not a grid item (`/tmp/claude-1001/s/122312863745/scratchpad/shots/scrolled-390.png`). `src/styles.css:188-207`. **Fix:** `legend { margin-bottom: var(--space-2); padding: 0; }`.

### P2-9. Checkboxes sit above their labels and are small (Obs)
Inline `flexDirection: row` has no effect on a `display:grid` `.field-group`. The box is 16×16 and the label 13 px tall (`/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-controls-390.png`). The spacing exception probably satisfies WCAG 2.5.8, but it is a poor touch target. `src/App.tsx:1102, 1225, 1344`. **Fix:** a `.check-row` class (flex, `min-height:44px`) with the input inside the label.

### P2-10. Key features are buried and grouping is flat (Obs, Code)
- Classic is one long column: content, ECC, two shape grids, colours, paint, size, margin, background, logo, poster.
- Poster, the last step, is at the very bottom and far from the preview and Export.
- "Paint style" does not say it means gradient.
- Foreground does not change Eye colour, which stays dark until changed separately (`src/App.tsx:199-200`).
- Icon fill appears only under Icons, below the ink picker.

**Fix:** sections "Content / Style / Colours / Logo / Export" with advanced items collapsed; rename to "Fill: Solid / Linear gradient / Radial gradient"; "Eyes match foreground" on by default; a "Poster" button beside Export.

### P2-11. Colour picking is limited (Code)
Only the native picker; the hex value is read-only `<code>`, so brand colours cannot be typed or pasted, and Classic has no presets. `src/App.tsx:137-155`. **Fix:** an editable hex input beside the swatch, shared presets, "Swap colours" and "Reset".

### P2-12. Re-uploading a removed file does nothing (Obs for logo; Code for image)
The file input keeps its value after "Remove", so choosing the same file fires no `change`. `src/App.tsx:1068, 1127-1131, 1170-1174`. **Fix:** set `event.target.value = ""` after reading.

## P3

- **P3-1. "Rounded" swatch looks identical to "Square" (Obs).** `--radius-sm: 0` (`src/styles.css:16, 375`). Use an explicit radius or render real module previews.
- **P3-2. Small uppercase monospace (Obs).** 10.56-12 px for labels, details and errors (`src/styles.css:93-101, 202-209, 356-362`). Use at least 12-13 px with less letter spacing.
- **P3-3. Generated art has no accessible name (Obs).** Doodle's preview is an unnamed `img`; Classic is named "Generated QR code" but not what it encodes. Add `aria-label="QR code for <content>"` on the frame.
- **P3-4. Decorative hierarchy competes with the task (Obs).** The large title and "01 / 02 Configuration record / Output specimen" headers take vertical space; section titles are not headings, while the module count is the `h2`. Shrink the header, use real section headings, and demote the module count.
- **P3-5. Export gives no feedback and uses fixed names (Code).** Always `qr-shape-studio.svg/.png` (`src/App.tsx:111, 130`). Name by host and variant, show "Saved", consider "Copy PNG".
- **P3-6. Poster copy defaults (Code).** A cleared subtitle is refilled with the host or "Open the link", even for plain text, so it cannot be removed (`src/App.tsx:696-710`).

- **P3-7. Poster preview does not match the export (Obs).** The decorative circles spill past the yellow background (`/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-long-Stack.png`, `/tmp/claude-1001/s/122312863745/scratchpad/shots/poster-transparent.png`). The inline `aspect-ratio` is set on `.svg-frame`, which includes 24 px padding, so the SVG box (472×638.6, ratio 0.739) differs from the poster (1024×1352, ratio 0.757) and artwork outside the `viewBox` shows in the gap. `src/App.tsx:1494-1498`, `src/styles.css:555-568`. **Fix:** move the padding to a wrapper, or set the ratio on the SVG itself.

## Works well / no issue found

- No horizontal overflow: default Classic at 390, 768 and 1440 px; all other variants (images uploaded for Pixel and Halftone) and Classic with logo and poster open at 390 and 768 px.
- Measured text contrast is 4.52:1 to 16:1 (eyebrow, notes, small details, labels, buttons, pass badge).
- In those same states, buttons, text fields and sliders measure at least 44 px; only the checkboxes are smaller (P2-9).
- Fieldsets, labelled inputs and `aria-pressed` give a clear accessibility tree.
- Switching Doodle → Classic mid-generation shows the correct Classic result with no stale art.
- Changing ink recolours instantly without redrawing.
- Oversized and corrupt images are rejected with a message.
- Low contrast, small quiet zone, transparent background and icon-fill clashes are warned; failed scans disable export.
- Unsupported message characters are explained ("Skipped what the pen can't write").
- Pixel Art and Halftone rendered the test image in about 1 s.
- A `prefers-reduced-motion` rule exists (`src/styles.css:720`).

## Top 10 quick wins

| # | Change | Fixes |
|---|---|---|
| 1 | `preventDefault` on form submit | P1-4 |
| 2 | Remove `maximum-scale` and `user-scalable` | P1-5 |
| 3 | Visually hide file inputs and add `:focus-within` | P0-1 |
| 4 | Shared Size validation that also gates export | P1-3 |
| 5 | Solid, high-contrast focus outline | P2-7 |
| 6 | Sticky desktop preview | P1-6 (part) |
| 7 | Let `.preview` grow for posters | P2-1 |
| 8 | Legend margin and a `.check-row` class | P2-8, P2-9 |
| 9 | Ignore clicks on the active variant; reset file input values | P2-3, P2-12 |
| 10 | Rewrite error copy and use a neutral empty state | P2-2 |

## References

World Wide Web Consortium. (2024, December 12). *Web Content Accessibility Guidelines (WCAG) 2.2*. https://www.w3.org/TR/WCAG22/

Criteria used: 1.4.3, 1.4.4, 1.4.11, 2.1.1, 2.4.3, 2.4.7, 2.5.8, 4.1.3. No journal literature was consulted; the non-WCAG recommendations are design judgement based on the observations above.
