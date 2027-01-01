# QR Shape Studio: contextual help and accessibility analysis

**Date:** 2027-01-02 · **Commit:** `751ec3e` · **Live:** https://qr.glassgallery.my.id/ (its JS and CSS hashes, `index-yaXHIu46.js` and `index-CM7tD1Ub.css`, match local `dist/`)

**Method.** Source review plus headless Chromium 1200 (`playwright-core`) on the live site at 320, 390 and 1440 px, including forced colours, text spacing and a one-change-per-page scan-gate matrix. **Obs** = reproduced live. **Code** = read from source. Not tested: screen readers, real phones or cameras, Safari, Firefox, long poster copy, halftone and pixel output quality, Doodle timing.

## 0. Findings that shape the help work

1. **Several shape options fail the scan gate on an otherwise default design (Obs).** With the default URL, ECC H, default colours: dot **Circle, Diamond, Custom** fail; eye **Circle, Diamond** fail. Dot Square/Rounded, eye Square/Rounded, all Fluid eye styles, all three poster templates, ECC L/M/Q, transparent background and margin 0 pass. This is the app's jsQR gate (`src/core/scan/check.ts:131`) on one input, not a phone test.
2. **The failure advice cannot fix that (Code + Obs).** It says "adjust colours, logo, margin or contrast" and offers **Reset colours** (`src/App.tsx:980-987, 1211-1214`). Shape is not mentioned.
3. Decide per option: fix the renderer or gate, or label the option "may not scan". The copy below assumes neither has happened yet; update it if the renderer is fixed.

## 1. Help popover inventory

**Rules:** one `?` per group or field, never per option. Trigger sits at the right end of the field's heading row (section 2.4). Body is at most about 40 words. The `id` is the key in the content file. Line numbers refer to `src/App.tsx`.

### Always present

- `variant` (Variant, :1056). "Pick the look of your code. Classic and Fluid are the most adjustable. Pixel Art and Halftone use your photo. Doodle and Icons draw artwork. Check the scan status after switching."
- `content` (Content, :1340). "The link or text people get when they scan. A bare address like example.com gets https:// added. Shorter content gives bigger squares that are easier to scan."
- `scan` (status line, :1197). Put the trigger and panel in an always-rendered heading row **outside** `#scan-status`: that element is the Export buttons' description, and the badge itself disappears on errors. "We read your design with a test scanner, including small and blurred copies. Export unlocks when it passes. This is not a guarantee: test with a real phone before printing."
- `export` (toolbar, :1132; one `?` for both buttons). "SVG stays sharp at any size and suits print. PNG is a fixed-size picture for chat and documents. Both unlock only after the scan check passes."
- `svg-source` (:1320; sibling before `<details>`, not inside `<summary>`). "The drawing instructions behind your code, for designers and developers. You do not need this to export."

### Classic and Fluid

- `ecc` (Error correction, :1361). "Lets a code still scan when part is covered or damaged. Higher levels allow more damage but make a denser pattern. Keep H if you add a logo."
- `dot-shape` (Classic, :1381). "Changes the small squares that hold your data. Square and Rounded are safest. Circle, Diamond and Custom can fail the scan check."
- `custom-path` (only when Custom, :1419; covers path and ViewBox). "Draw one square of the code as an SVG path. ViewBox is four numbers giving its coordinate area, such as 0 0 1 1. Solid shapes that fill most of the area scan best."
- `eye-shape` (Classic, :1399). "The three large corner markers a camera uses to find your code. Square or Rounded scan best. Circle and Diamond can fail the scan check."
- `fluid-eye` (Fluid, :1444). "Style of the three corner markers that cameras look for. Keep them clear and dark against the background."
- `fluid-radius` (Fluid, :1459). "How round the connected shapes look. Check the scan status after large changes."
- `foreground` (:1471). "Colour of the code itself. Use a dark colour on a light background, with contrast of at least 4.5:1."
- `eyes-match` (check row, :1472; also covers Eye color, :1487). "Keeps the corner markers the same colour as the code. Turn off to choose another. Keep it just as dark."
- `fill-style` (:1490). "Solid uses one colour. Linear and Radial blend two colours. Both colours must be dark enough against the background."
- `gradient-end` (only for gradients, :1510). "The second colour of the blend. Pale end colours are a common reason for scan failure."
- `gradient-angle` (Linear only, :1518). "Direction of the blend in degrees, 0 to 360. It changes the look only; the two colours matter most for scanning."
- `size` (:1533, :1757, :1812). "Width of the exported image in pixels, 128 to 4096. Use 1024 for screens and 2048 or SVG for print."
- `margin` (:1535). "The empty border around the code, measured in code squares (0 to 16). Use at least 4 so cameras can find it."
- `background-mode` (:1548). "Transparent lets the surface behind show through. Place it only on light, plain surfaces: we test it on white."
- `background` (:1570). "Colour behind the code. Light, plain colours scan best."
- `logo` (Classic, :1575). "Adds an image in the middle. PNG, JPG, WebP, GIF or SVG, up to 1 MB. Uploading sets error correction to H. Keep it small and recheck the scan status."
- `logo-size` (:1600). "How much of the code the logo covers. Smaller is safer."
- `logo-space` (Clear space, :1609). "Empty padding around the logo. It separates the logo from the code but also hides more of it."
- `logo-plate` (check row, :1618; covers plate colour). "A solid patch behind the logo so it stands out. Pick a colour that contrasts with your logo."

### Pixel Art and Halftone

- `source-image` (:1658). "Your photo becomes part of the code. PNG, JPG, WebP or GIF, up to 4 MB. Simple, high-contrast subjects work best. The file is processed in your browser."
- `pixel-detail` (:1702). "More detail shows more of your picture but makes smaller squares, which are harder to scan from a distance. Start with Medium."
- `halftone-strength` (:1719). "How strongly the photo shows through. If the code would not read, we lower the effect automatically."
- `image-contrast` (:1730). "Separates light and dark parts of your photo before it is turned into squares. Raise it if the picture looks flat."
- `image-invert` (check row, :1739). "Swaps the light and dark parts of the photo. It does not swap your code colours."
- `foreground` / `background` (:1749-1755). Reuse the Classic entries.
- `size` (:1757). Reuse.

"Processed in your browser" is Code: uploads are read with `FileReader` (:521, :544) and no upload request was found. Re-check before shipping that sentence.

### Doodle and Icons

- `message` (:1769). "Short words drawn on the design, up to 44 characters. This is not what the code opens; Content is. Characters the pen cannot draw are skipped."
- `ink` (:1784; covers swatches and Custom ink). "Colour of the drawing and the code. Choose a dark ink: it is drawn on white."
- `icon-fill` (Icons, :1809). "Flat colour inside the icons. Keep it much lighter than the ink so the code stays readable."
- `shuffle` (toolbar, :1105). "Draws a new layout. It can take several seconds; Cancel stops it. Your content and colours stay the same."

### Poster (shown once a QR exists)

- `poster` (check row, :1227). "Places your code in a printable frame with a headline and call to action. The finished poster is scan-checked."
- `poster-template` (:1242). "Stack is tall, Wide is landscape, Circle is a round badge. Preview each before printing."
- `poster-headline` (:1259). "The large text people read first. Up to 40 characters; leave empty to hide it."
- `poster-subtitle` (:1271). "Optional detail such as your web address. Up to 80 characters. The grey example text is not printed unless you type it."
- `poster-footer` (:1284). "Tell people what to do, for example Point your camera. Up to 48 characters."
- `poster-colors` (one `?` on a new shared "Poster colours" heading, :1295). "Background and text colours for the frame. Keep them strongly contrasted; the code keeps its own colours."

The subtitle sentence matters: the placeholder shows the host (:976, :1279) but an empty subtitle is omitted (:884, `src/core/poster/index.ts:124`). Better fix: make the placeholder read "e.g. example.com".

**Not popovers:** warnings, errors and the disabled-export reason must be visible text. Cancel, Remove and Reset colours are self-describing.

**Tab-stop cost (Code estimate, one per `?`, poster off):** Classic 17 (+1 custom, +2 logo sliders, +1 plate, +1 gradient end, +1 angle), Fluid about 16, Pixel/Halftone about 13, Doodle/Icons about 10-11; poster on adds 5. This is acceptable because each follows its own label. If testing shows it is tiresome, remove `background`, `logo-size` and `gradient-angle` first.

## 2. Popover design specification

### 2.1 Pattern

Use a **non-modal disclosure** opened by a real button, with content in a native `popover="auto"` element.

- Not `role="tooltip"`: a tooltip appears on hover or focus and only describes its trigger; it is a poor fit for tap-to-open on touch. The APG tooltip pattern is also marked work in progress (W3C WAI, n.d.-c).
- Not a modal dialog: the content is a few sentences with no controls, so trapping focus would add work.
- No hover opening. This keeps WCAG 1.4.13 out of scope.
- If help ever gains links or controls, switch to `role="dialog"`, add `aria-haspopup="dialog"`, move focus inside on open and return it on close.

### 2.2 Attributes

| Element | Attributes |
|---|---|
| Trigger | `<button type="button">`, `aria-label="Help: <field name>"`, `popovertarget={id}`, `aria-controls={id}`, `aria-expanded` kept in sync from `onToggle`; **no** `aria-haspopup`; the `?` glyph is `aria-hidden` |
| Panel | `<div id={id} popover="auto" role="note" aria-label="<field name> help">`, plain paragraphs, placed in the DOM directly after the trigger |

`popovertarget` already exposes expanded state but does not set `aria-controls` or `aria-haspopup` (MDN contributors, n.d.). The explicit attributes are harmless and testable. Do not put `aria-describedby` on the trigger: it would read the whole text on every Tab.

### 2.3 Behaviour

| Input | Result |
|---|---|
| Enter or Space on trigger | Toggle. Focus stays on the trigger. |
| Escape | Close (native); focus remains on, or returns to, the trigger. |
| Tab / Shift+Tab | Moves on normally. Close the panel when focus lands outside trigger and panel (a `focusin` listener while open), so it cannot cover the next control. |
| Outside click or tap | Close (native light dismiss). |
| Tap inside the panel | Stays open (do not close on `blur`). |
| Open another `?` | The previous one closes (`auto`). |
| Variant change | The component unmounts; no focus move needed. |

Screen-reader users reach the text as the next item after the button. Whether that is discoverable enough must be checked with NVDA and VoiceOver.

### 2.4 Markup: never put the trigger inside `<label>` or `<legend>`

It would pollute the field or group name, and `.check-row` is itself a label.

```tsx
// fieldset: keep the legend for the name, draw the visible heading separately
<fieldset className="field-group">
  <legend className="sr-only">Dot shape</legend>
  <div className="field-head"><span aria-hidden="true">Dot shape</span><HelpTip topic="dot-shape" /></div>
  ...
</fieldset>

// text input, textarea, and inside SizeField / SliderField / ColorField
<div className="field-head"><label htmlFor={id}>{label}</label>{help && <HelpTip topic={help} />}</div>

// check row
<div className="check-line"><label className="check-row">...</label><HelpTip topic="eyes-match" /></div>
```

- `.color-field` is a grid: change `.color-field label { grid-column: 1 / -1 }` (`src/styles.css`) to target `.field-head`.
- `.field-head span` needs the same type styles as `label, legend`.
- `.label-count` uses `float: right`, so place the count before the trigger without overlap. Keep it inside the label only if the name "Headline 7/40" is acceptable; otherwise move it out and link it with `aria-describedby`.

### 2.5 Visual, touch and positioning

- Hit area 44 × 44 px (the global `button { min-height: 44px }` already sets the height) with a 24 px visible circle; use negative block margin so headings stay compact. WCAG 2.5.8 needs only 24 × 24 px.
- `.preview-panel` scrolls (`overflow-y: auto`) and `.preview` clips. The popover **top layer** escapes both, so no portal or `z-index` is needed.
- Override the browser defaults: `inset: auto; margin: 0; position: fixed; width: min(320px, calc(100vw - 16px)); max-height: 50vh; overflow: auto`.
- Wider than 640 px: below the trigger, flip above if there is no room, clamp 8 px from edges.
- 640 px and narrower: bottom sheet (`left/right/bottom: 8px`). If it would cover the trigger, dock it at the top instead (supports 2.4.11).
- Reposition on `resize` and capture-phase `scroll` while open.
- Do not depend on CSS anchor positioning yet: support is recent and partly incomplete (Deveria, n.d.; MDN contributors, 2026a). The Popover API has been Baseline since January 2025 (MDN contributors, 2026b). Older browsers would show every panel inline. Hide them with `@supports not selector(:popover-open) { [popover] { display: none } }` (a plain `:not(:popover-open)` rule is dropped there as an invalid selector), or feature-detect in `HelpTip` and toggle `hidden` from state so help still opens.
- Opaque surface, 1 px border (use `CanvasText` under `forced-colors`), text at least 14 px, no uppercase.
- No entry animation. If one is added, put it inside `prefers-reduced-motion: no-preference`.

## 3. Remaining accessibility gaps

"Fails" marks a likely WCAG 2.2 failure; "BP" is best practice. Confirm conformance with assistive technology.

### Status messages and errors

| # | Gap | Evidence | Fix | Type |
|---|---|---|---|---|
| A1 | Scan failure and warnings are never announced: `liveMessage` has no `fail` branch. | Code :1027-1043; Obs (live region empty with a failed badge) | Announce the failure with advice, and new warnings. | Fails 4.1.3 |
| A2 | `exportNote` outranks scan status and goes stale. After export, choosing Circle dots shows "Scan check failed" and "SVG downloaded."; the live region still says only "SVG downloaded." | Obs; :1035 | Clear the note whenever `output.svg` changes; announce it once from its own region. | Fails 4.1.3 |
| A3 | Invalid Size: export disabled while badge and live region say the scan passed; the `title` blames the scan check. | Obs (Size 5); :971, :1137 | Compute one `exportBlockReason`, show it as text, reference it with `aria-describedby`. Use `aria-disabled` so the button stays focusable. **Required with it:** `handleSvgExport` and `handlePngExport` (:1005-1019) check only `!output`, so both must return early on `!canExport`, or blocked designs would download (regressing P1-3). Add an `[aria-disabled="true"]` style; `.primary-button:disabled` will not match. Point `aria-describedby` at the reason text only, not at `#scan-status`, whose description also picks up "Reset colours". | BP (3.3.1 is met at the field) |
| A4 | Margin, ViewBox and custom-path errors appear only in the preview: no `aria-invalid` or link to the field. Margin shows developer text "export.margin must be an integer between 0 and 16". | Obs; :243-272 | Validate beside each field as `SizeField` does; map the margin message. | 3.3.1 met only partly; BP |
| A5 | Errors are announced twice (`role="alert"` plus the status region). | Code :1033, :1177, :1199 | One channel per message. | BP |
| A6 | Invalid hex text silently reverts on blur. | Code :185-201 | Keep the draft, set `aria-invalid`, show "Use a colour like #1a2b3c". | Fails 3.3.1 (likely) |
| A7 | "Checking scan" / "Scan passed" may repeat on every edit or slider step. | Code :906-911 | Debounce announcements by about 1 s; skip "checking". | BP |

### Focus, order and structure

| # | Gap | Evidence | Fix | Type |
|---|---|---|---|---|
| B1 | Focus drops to `<body>` after **Remove logo** and **Cancel**. Remove image uses the same pattern (Code). | Obs; :1120, :1636, :1684 | Focus the upload input, or Shuffle. | Fails 2.4.3 (likely) |
| B2 | Desktop shows the form left and preview right, but the DOM and Tab order are preview first ("02" before "01"). | Obs (Tab log: Export before Content) | Keep the DOM; place preview in the left column (`grid-template-areas: "preview controls"` **and** `grid-template-columns: minmax(0, 1fr) minmax(340px, 420px)`) so both breakpoints match, and renumber the section labels. Moving the form first would instead bury the mobile preview. | 2.4.3 risk |
| B3 | Only headings are the `h1` and an `h2` holding the module count; panels have no headings. | Obs | `h2` "Preview" and "Settings" (label the regions with them); module count becomes text. | BP (1.3.1, 2.4.6 related) |
| B4 | No skip link. Six variant buttons precede the content. | Obs | "Skip to content field" link. | BP on a single page, not a clear 2.4.1 failure |
| B5 | The `header` inside a `section` is not a banner landmark; the outer section merely repeats `main`. | Code :1047-1053 | Move `header` out of the section; drop the wrapper's label. | BP |
| B6 | `role="img"` wraps an SVG that is also an `img` named "Generated QR code". | Obs (a11y tree) | Set `aria-hidden` on the inner SVG. | BP |

### Forms, perception and interaction

| # | Gap | Evidence | Fix | Type |
|---|---|---|---|---|
| C1 | In forced-colours mode, selected options are indistinguishable and shape swatches vanish (they use background colour only). | Obs (emulated) | `@media (forced-colors: active)`: `outline` or `Highlight` border for `[aria-pressed="true"]`; `forced-color-adjust: none` on swatches. | Serious; treat as 1.4.1 / 1.4.11 risk |
| C2 | After an upload, the file control's name becomes the file name, losing its purpose. | Code :1578, :1661 | Keep "Upload logo" in the label; show the file name as description. | 2.4.6 risk |
| C3 | Sliders announce bare numbers; the "%" is in an unassociated `<code>`. | Code :294-305 | `aria-valuetext={value + suffix}`. | BP |
| C4 | Disabled export explanation relies on `title`. | Code :1137 | Covered by A3. | BP |
| C5 | The SVG source `<pre>` and the sticky preview panel are scroll areas; keyboard scrolling outside Chromium is untested. | Code | `tabIndex={0}` and a name on the `<pre>`. | 2.1.1 risk |
| C6 | Spelling mixes "Eye color", "Colored" and "colour". | Code | Pick one. | BP |
| C7 | On mobile the preview scrolls away while editing. | Obs (390 px) | Compact sticky status bar; verify it does not obscure focus (2.4.11). | BP |
| C8 | Small uppercase monospace remains (ink labels 0.68rem). | Code `styles.css` | Minimum 12 px. | BP |

**Checked with no issue found:** `lang="en"`; zoom enabled; no horizontal overflow at 320, 390 and 1440 px; no clipped button text at 320 px with WCAG text-spacing overrides (1.4.12); checkbox rows are 44 px high; solid 3 px focus outline; fieldsets and `aria-pressed` give named groups and states; `Transparent`/margin warnings are visible text with a symbol, not colour alone; a reduced-motion rule exists. Contrast was not re-measured here; the prior audit measured 4.52:1 or better for text.

### Regression guard: `docs/ui-ux-audit.md` at `751ec3e`

| Item | Now | Keep intact when adding help |
|---|---|---|
| P0-1 keyboard uploads | Fixed (Code, Obs 1 px input) | `.upload-target:focus-within`; no `?` inside the upload label |
| P1-1 Doodle failure | Progress, Cancel, fallback present (Code); timing not re-measured | Shuffle help must not steal focus |
| P1-2 poster text | Renderer rewritten, limits and counters added; long copy not re-tested | Counters and `maxLength` |
| P1-3 invalid Size | Export blocked (Obs); messaging gap A3 | Gate on `sizeError` |
| P1-4 Enter reload | Fixed (Code :1332) | Every help button needs `type="button"` |
| P1-5 zoom | Fixed (Obs) | Viewport meta |
| P1-6 preview visibility | Desktop sticky; mobile and order partial (B2, C7) | Top-layer popover, no clipping |
| P1-7 art lost | Cached (Code :730-737) | Do not remount app state |
| P2-1, P3-7 poster preview | CSS changed to fix (Code) | Preview sizing |
| P2-2 error copy | Partial (A4) | `friendlyError` |
| P2-3, P2-12 | Fixed (Code) | Early return; input value reset |
| P2-4 normalisation | Fixed (Code) | "Encodes:" note |
| P2-5 scan status | Partial (finding 0.2, A1); poster is now scanned (Code :892) | Poster in the gate |
| P2-6 progress | Persistent live region, `aria-disabled` Shuffle, Cancel; B1 remains | One live region |
| P2-7, P2-8, P2-9 | Fixed (Code, Obs) | Focus outline; legend spacing; `.check-row` 44 px |
| P2-10 grouping | Partial ("Fill style", eyes match) | Labels |
| P2-11 colour entry | Hex fields and Reset added; A6 | Hex accessible names |
| P3-1, P3-3, P3-5 | Fixed, with B6 and A2 | Preview name; file names |
| P3-2, P3-4 | Open | n/a |
| P3-6 poster defaults | No refill now; placeholder misleads (section 1) | Empty means hidden |

## 4. Architecture and test plan

### Files

```
src/help/content.ts          topic map (all copy, one place)
src/help/position.ts         pure placement function
src/help/position.test.ts
src/help/content.test.ts
src/components/HelpTip.tsx   trigger and panel
src/components/FieldHead.tsx heading row with optional help
e2e/a11y.mjs                 playwright-core script, optional
```

`src/App.tsx` is 1,827 lines. Move `ColorField`, `SizeField` and `SliderField` into `src/components/` in the same change, each taking `help?: HelpId`. Do not split further as part of this work.

```ts
export const HELP = {
  "dot-shape": { name: "Dot shape", body: "..." },
} as const satisfies Record<string, { name: string; body: string }>;
export type HelpId = keyof typeof HELP;

export function placePopover(
  anchor: { top: number; bottom: number; left: number; right: number },
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
): { top: number; left: number };

export function HelpTip(props: { topic: HelpId }): JSX.Element; // ids via useId()
```

`HelpTip` keeps `open` from `onToggle`, positions the panel through a ref, and adds the `focusin`, `scroll` and `resize` listeners only while open. No new runtime dependency. React 19 is in use; confirm `popover`, `popoverTarget` and `onToggle` type-check with `npm run build`.

### Tests

**Vitest (already installed, no DOM needed):**
- `placePopover`: below, flipped, clamped left and right, narrow viewport, trigger under the bottom sheet.
- `HELP`: every entry has a name and body, body at most 240 characters, names unique except intended reuse.

**Browser script (`playwright-core` from an existing install; path by environment variable):**
1. For each variant, each `?` is named "Help: …", is at least 24 px, and `aria-controls` resolves.
2. Enter and Space toggle; `aria-expanded` follows; Escape closes with focus on the trigger.
3. Tab away closes; outside click closes; tap inside keeps it open; only one open.
4. At 320, 390, 768 and 1440 px the open panel is inside the viewport and does not fully cover its trigger.
5. Field and group names are unchanged ("Dot shape", not "Dot shape ?").
6. Enter on a `?` does not submit or change state.
7. Activating a blocked Export (failed scan, invalid Size) produces no download.
8. Live region reports scan failure; export note clears after an edit (A1, A2).
9. Focus is not on `body` after Cancel or Remove (B1).
10. Scan-gate matrix from section 0, so help copy and behaviour cannot drift.
11. Forced-colours screenshot shows the selected option.

**Optional, needs a new dependency:** `axe-core` in the browser script; `jsdom` with Testing Library for component tests.

**Manual:** NVDA with Firefox and Chrome, VoiceOver on iOS Safari, TalkBack; 200% and 400% zoom; a real-phone scan of one export per variant.

## 5. Implementation checklist

### P0: do first, or together with the popovers
- [ ] Decide on Circle/Diamond/Custom shapes (fix or label) and add shape advice to the failure message (0).
- [ ] Announce scan failure and warnings; stop the stale export note (A1, A2).
- [ ] One visible export-block reason (A3).
- [ ] `content.ts`, `position.ts`, `HelpTip`, `FieldHead` with the markup rules in 2.4.
- [ ] Add help to: variant, content, error correction, dot and eye shape, colours, margin, background, logo, source image, scan, export.

### P1
- [ ] Remaining help topics.
- [ ] Focus after Cancel and Remove (B1).
- [ ] Field-level errors for margin, ViewBox, path and hex (A4, A6).
- [ ] Forced-colours styles (C1).
- [ ] Match visual and DOM order on desktop (B2); add panel headings (B3).
- [ ] Upload names (C2), slider value text (C3), poster subtitle placeholder.
- [ ] Vitest cases and browser script.

### P2
- [ ] Skip link, banner landmark, nested image (B4-B6).
- [ ] Single announcement channel and debounce (A5, A7).
- [ ] Focusable SVG source, spelling, mobile status bar, minimum type size (C5-C8).

## References

Deveria, A. (n.d.). *CSS anchor positioning*. Can I use. Retrieved January 2, 2027, from https://caniuse.com/css-anchor-positioning

MDN contributors. (2026a, August 24). *anchor-name*. MDN Web Docs. https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/anchor-name

MDN contributors. (2026b, December 10). *Popover API*. MDN Web Docs. https://developer.mozilla.org/en-US/docs/Web/API/Popover_API

MDN contributors. (n.d.). *Using the Popover API*. MDN Web Docs. Retrieved January 2, 2027, from https://developer.mozilla.org/en-US/docs/Web/API/Popover_API/Using

World Wide Web Consortium. (2024, December 12). *Web Content Accessibility Guidelines (WCAG) 2.2* (W3C Recommendation). https://www.w3.org/TR/2024/REC-WCAG22-20241212/

World Wide Web Consortium Web Accessibility Initiative. (n.d.-a). *Dialog (modal) pattern*. ARIA Authoring Practices Guide. https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/

World Wide Web Consortium Web Accessibility Initiative. (n.d.-b). *Disclosure (show/hide) pattern*. ARIA Authoring Practices Guide. https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/

World Wide Web Consortium Web Accessibility Initiative. (n.d.-c). *Tooltip pattern*. ARIA Authoring Practices Guide. https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/

No journal literature was consulted. Help copy, layout choices and priorities are design judgement grounded in the observations above.
