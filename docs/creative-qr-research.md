# Creative QR options for QR Shape Studio

Research date and access date for all web sources: 2027-01-01.

## 1. Bottom line

1. Add a scan gate to Classic first. `isReadable` (`src/core/doodle/scanCheck.ts`) runs only for Doodle and Icons; Classic never calls it. It is a prerequisite for every style below.
2. Best next variants, in ranked order: **Poster** (frame and CTA), **Gradient**, **Fluid** (connected modules and unified eyes), **Pixel Art (QArt)**, **Photo Halftone**.
3. Keep rendering local and write it in-house. Avoid GPL/AGPL code (QRBTF, amazing-qr, QuickChart) in this MIT repo.
4. Defer AI diffusion art: it needs a GPU backend, and output has to be re-verified per image.
5. **Licence issue in existing code:** the README says Doodle/Icons are adapted from Doodle QR (Arman, n.d.). I found no licence statement on the site and no public repository through one GitHub search. Without a grant, the repo's MIT licence may not cover that code. Ask the author for written permission before redistributing or extending it.

## 2. What the code supports today

| Area | Current state | Consequence |
|---|---|---|
| Renderer (`src/core/qr/svg.ts`) | Every dark module is drawn separately; finder modules get their own shape and colour but remain 49-cell grids | Connected modules and solid ring/pupil eyes are missing; both are renderer-only work |
| Validator (`validator.ts`) | 6-digit hex only; background is `none` or solid | Gradients and image backgrounds need type and validator changes |
| Logo | Painted over modules; upload sets ECC to H, user can lower it afterwards; size 8-32% of width | No check that the result still decodes |
| Colour | No contrast or inversion check | Users can make unreadable codes |
| Quiet zone | `margin` accepts 0-16 | Values below 4 break the DENSO WAVE guidance |
| Scan check | jsQR at five degradations, `inversionAttempts: "dontInvert"` | Synthetic test only; not real phone cameras; transparent backgrounds would read as black |
| Solver (`engine/qr.js`) | `solve({target, weight, spend})` fits a valid code to a target picture; level L, versions 1-13 | Image-matched QR is much cheaper than from scratch (licence caveat above) |
| Export | SVG, and PNG at the chosen size | Animation and video export do not exist |

## 3. Rating scales

- **Effort** (one developer, estimate): S = up to 1 day; M = 2-5 days; L = 1-3 weeks; XL = more than 3 weeks or new infrastructure.
- **Scan risk:** Low = module centres, finders and contrast preserved; Med = shape or tone distortion that needs the gate; High = data is overwritten or synthesised and may fail per image.
- **Differentiation:** 1 (common) to 5 (rare).
- **Feasibility:** fit with a local, static, client-only React app.

All effort, risk, feasibility and differentiation ratings are my engineering judgement, not measurements. I found one older experiment on grey tones (Cvitić & Pibernik, 2014), none giving scan rates for these styles in general.

## 4. Comparison table

| # | Option | Type | Feasibility | Licence / maintenance | Scan risk | Effort | Diff. |
|---|---|---|---|---|---|---|---|
| A | Connected / liquid / bar modules | Variant | High | Own code | Low-Med | M | 3 |
| B | Custom finder eyes (ring + pupil) | Classic option | High | Own code | Low-Med | S | 2 |
| C | Gradients | Variant or option | High | Own code | Med | S | 2 |
| D | Image background with halftone | Variant | High | Own code; check patents/licence of any copied method | Med-High | M-L | 4 |
| E | QArt image-matched code | Variant | High | Existing engine (licence unclear) or rsc/qr (BSD-3) | Med | M (L if ported) | 5 |
| F | Logo / centre embedding upgrades | Classic option | High | Own code | Med | S | 1 |
| G | Frame, card and CTA layouts | Variant | High | Own code | Low | S-M | 2 |
| H | Circular / shaped outline | Variant | High | Own code; qr-code-styling shows the approach (MIT) | Med | M | 3 |
| I | AI diffusion / ControlNet art | Variant | Low | OpenRAIL models; needs server | High | XL | 5 |
| J | Neural style transfer (ArtCoder type) | Variant | Low | Research code; licence not checked | High | XL | 4 |
| K | Animated SVG | Variant | High | Own code | Med | M | 4 |
| L | GIF/WebM video background | Variant | Medium | Own code; Segno/amazing-qr are Python | High | L | 4 |
| M | Third-party hosted API | Integration | Technically high, poor fit | QuickChart AGPL-3.0, free and paid tiers | Low | S | 1 |
| N | Print-safe export checks | Feature | High | Own code | Reduces risk | S | 1 |

## 5. Options in detail

### A. Stylised module patterns
Neighbour-aware paths (rounded only on free corners, vertical or horizontal bars, blobs). Build from the `boolean[][]` matrix in `svg.ts`. Keep timing and alignment patterns solid; today only finders are treated specially. Feasibility high; no dependency; risk Low-Med (thin bars and small dots reduce sampled area; my inference); effort M; differentiation 3. `qr-code-styling` offers `rounded`, `dots`, `classy`, `classy-rounded`, `square` and `extra-rounded` (kozakdenys, n.d.), so the look is common but expected.

### B. Finder / eye designs
Draw each eye as one outer ring and one pupil (square, rounded, circle, leaf), keeping the 7-5-3 module proportions. Feasibility high; own code; risk Low for rounded squares, Med for circles or leaves (inference); effort S; differentiation 2. QuickChart and qr-code-styling both expose separate ring and pupil styles (kozakdenys, n.d.; QuickChart, n.d.-a). It also fixes a weakness in the current renderer, where circle or diamond eyes break into separate dots.

### C. Gradients
SVG `linearGradient`/`radialGradient` on module and eye groups. Feasibility high; own code; risk Med because the lightest stop sets the contrast; effort S; differentiation 2. Require a minimum luminance ratio for every stop against the background (a heuristic of mine, not an ISO grade). The one experiment I found argues for caution: Cvitić and Pibernik (2014) took 12,150 photographs of printed codes whose data modules mixed grey tones, and concluded that mixing tones lowers decoding reliability. Two tones did best, five did worst, and high ECC lost less than low ECC. They recommend a single dark tone on white. The study used 2008-2012 phones and one scanning app, so today's rates will differ, but a gradient is a many-toned code: keep all stops very dark and close in luminance. Already listed as open in `docs/TODO.md`.

### D. Backgrounds and halftones
Split each module into 3×3 subcells; the centre carries the data bit and the other eight follow the picture. Chu et al. (2013) introduced halftone QR codes using a learned dictionary of replaceable patterns; Xu et al. (2018) describe its 3×3 subdivision. Garateguy et al. (2014) instead modify image luminance with halftoning masks and a probability-of-error model. The simple centre-subcell version is a small renderer; the published optimisations are not. Feasibility high (Canvas for image sampling); risk Med-High, depending on image tone; effort M (simple) to L; differentiation 4. Cvitić and Pibernik (2014) also found that strongly alternating tones under the code decoded poorly; their guidance keeps 50-80% of the dark-module area at full black, depending on the pattern. Keep finders, alignment, timing and quiet zone solid. Export as SVG rectangles stays vector but large (up to 9 times the module count).

### E. QArt: modules that form the picture
Cox (2012) uses Reed-Solomon linearity and free data bits to make the code itself draw an image, using low ECC to leave more freedom. Lin et al. (2015) likewise start from a Gauss-Jordan-built baseline and then improve rendering; Lin et al. (2013) compose codes from user-selected patterns. `engine/qr.js` already implements this kind of solver. Work left: image upload, threshold and dithering to `target`, edge/saliency to `weight`, worker call, UI. Risk Med (level L; `spend` uses up the repair margin, so default it low); effort M; differentiation 5. Limits: level L, versions 1-13, so short content. The solver alters padding bits and may sacrifice codewords, so always decode-check the exact payload. If the engine's licence cannot be cleared, port from `rsc/qr` (BSD-3-Clause; Cox, n.d.), which adds effort.

### F. Logo / centre embedding
Upgrades: remove modules under the plate (no half-covered dots), circle or rounded plates, never cover finders or alignment patterns, warn below level H. DENSO WAVE (n.d.-a) warns that overlaid illustrations invoke error correction and can make reading fail or slow. Nominal recovery is about 7/15/25/30% of codewords for L/M/Q/H (DENSO WAVE, n.d.-b); this is not "30% of the area may be covered". Risk Med; effort S; differentiation 1.

### G. Frame, card and CTA layouts
Wrap the existing SVG in a larger one: caption, border, "Scan to …" label, table tent, business card, Wi-Fi card. Keep the 4-module quiet zone inside the frame (DENSO WAVE, n.d.-c). Feasibility high; risk Low; effort S-M; differentiation 2. QuickChart supports captions (QuickChart, n.d.-a). I found no peer-reviewed evidence that CTA frames raise scan rates. Note that `downloadPng` assumes a square canvas and must handle other aspect ratios. SVG text depends on installed fonts; convert to paths or embed a font.

### H. Circular and artistic outlines
Keep the square symbol and its quiet ring intact, then fill the surrounding circle with decorative dots. qr-code-styling's `shape: 'circle'` adds random extra dots around the code (kozakdenys, n.d.). Never clip the matrix to a circle. Decorations next to the symbol can confuse detection, so keep a clear gap and use the gate. Risk Med; effort M; differentiation 3. The symbol becomes smaller for the same print size.

### I. AI diffusion / ControlNet image blend
Stable Diffusion 1.5 plus a QR ControlNet. QR Code Monster is tagged `openrail++` and its card says not every output is readable (Monster Labs, n.d.); SD 1.5 is under CreativeML OpenRAIL-M with use-based restrictions (CompVis, 2022). Research on robustness: Text2QR (Wu et al., 2024; CVPR), GladCoder (Xie et al., 2024; IJCAI), and DiffQRCoder (Liao et al., 2025; WACV), whose authors report scanning success rising from 60% for ControlNet alone to 99% in their experiments. Those are author-reported results under their setup. Feasibility low for this static app (GPU inference, backend, moderation, cost); risk High; effort XL; differentiation 5. A cheaper bridge: export a control image on a grey background for use in the user's own tool, plus an "upload result and verify" step. `antfu/qrcode-toolkit` (MIT, last push 2024-07-30) does base-image generation and misalignment comparison (antfu, n.d.).

### J. Neural stylisation
Xu et al. (2019) blend, style-transfer and then correct errors; ArtCoder (Su et al., 2021) optimises style transfer for scan robustness. Both need model inference. Feasibility low; effort XL; risk High; differentiation 4. Use as design reference only. Adversarial halftone codes (Kamnounsing et al., 2024) target image classifiers and are not a product feature for this app.

### K. Animated SVG
CSS or SMIL (MDN, n.d.) reveal, ripple or colour-cycle effects that settle into a static valid code. `@bitjson/qr-code` (MIT, 1.0.2, last push 2023-02-28) ships several animation presets (bitjson, n.d.). Feasibility high; risk Med (a frame mid-animation may not decode); effort M; differentiation 4. Rules: finders never move, every resting frame passes the gate, respect `prefers-reduced-motion`, and offer pause for motion over 5 s (World Wide Web Consortium, 2024, SC 2.2.2). PNG export must render the resting state. I found no peer-reviewed study of scan reliability for animated codes.

### L. GIF / video backgrounds
Segno with `qrcode-artistic` makes image or animated-GIF backgrounds (Heuer, n.d.); amazing-qr does similarly but is GPL-3.0 (x-hw, n.d.). Both are Python, so the browser app would need its own compositor and encoder (`MediaRecorder` for WebM; GIF needs an encoder library). Doodle QR's own page lists an MP4 option (Arman, n.d.). Feasibility medium; risk High; effort L; differentiation 4; no print value.

### M. Third-party hosted APIs
See section 6. Poor fit: the payload would leave the browser.

### N. Print-safe and vector constraints
- Quiet zone: 4 modules on all sides (DENSO WAVE, n.d.-c). Enforce or warn.
- Module size: DENSO WAVE's worked example uses 0.254 mm (4 dots at 400 dpi); it is an example, not a universal minimum. Show the resulting mm per module for a chosen print width.
- Prefer dark-on-light; flag inverted designs, which the current gate rejects.
- Uploaded logos stay embedded rasters unless they are SVG; say so on export.
- SVG colours are screen colours; proof any CMYK conversion (inference).
- Standard: ISO/IEC 18004:2024 (International Organization for Standardization, 2024). The full text is paywalled and was not reviewed.
- DENSO WAVE states the code is free to use when it follows JIS/ISO, and asks users of non-conforming variants to contact patent holders (DENSO WAVE, n.d.-d). Heavily modified "QR-like" codes are therefore a legal as well as a scanning question.

## 6. Libraries, generators and APIs

Versions and dates come from the npm/PyPI registries; licences and last push from the GitHub API, all on 2027-01-01. "Use" means what I recommend for this MIT repo.

| Project | Licence | Latest release / last push | Fit | Use |
|---|---|---|---|---|
| [qrcode (node-qrcode), current encoder](https://github.com/soldair/node-qrcode) | MIT | 1.5.4 (2024-08) / 2024-08 | Matrix source | Keep |
| [qr-code-styling](https://github.com/kozakdenys/qr-code-styling) | MIT | 1.9.2 (2025-04) / 2026-02 | Module, eye, gradient, circle styling | Inspiration; adopting it would replace the renderer |
| [qr-creator (nimiq, n.d.)](https://github.com/nimiq/qr-creator) | MIT | push 2024-01 | Small; gradients, rounding | Inspiration |
| [@bitjson/qr-code](https://github.com/bitjson/qr-code) | MIT | 1.0.2 (2023-02) | Animated web component | Inspiration |
| [qrcode-generator (kazuhikoarase)](https://github.com/kazuhikoarase/qrcode-generator) | MIT | 2.0.4 (2025-08) | Encoder | Not needed |
| [Nayuki QR-Code-generator ("qr-code-generator")](https://github.com/nayuki/QR-Code-generator) | MIT (stated in readme) | push 2026-11 | Reference encoder, mask/version control | Alternative for QArt |
| [paulmillr/qr](https://github.com/paulmillr/qr) | MIT or Apache-2.0 | 0.7.3 (2026-12) | Encoder and decoder | Candidate second decoder |
| [jsQR, current checker](https://github.com/cozmo/jsQR) | Apache-2.0 | 1.4.0 (2021-04) | Scan gate | Keep; release is old |
| [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) | MIT | 3.1.9 (2026-12) | Independent decoder | Add as second gate decoder |
| [uqr](https://github.com/unjs/uqr) | MIT | 0.1.3 (2026-04) | Tiny SVG encoder | Not needed |
| [react-qr-code](https://github.com/rosskhanas/react-qr-code) / [qrcode.react](https://github.com/zpao/qrcode.react) | MIT / ISC | 2.2.0 (2026-06) / 4.2.0 (2024-12) | Plain React components | No creative gain |
| [QRBTF (Latent Cat, n.d.)](https://github.com/latentcat/qrbtf) | GPL-3.0 | release v1.3; push 2026-11 | Rich parametric styles, AI on hosted site | Inspiration only; copying code imposes GPL |
| [react-qrbtf (CPunisher, n.d.)](https://github.com/CPunisher/react-qrbtf) | MIT | archived; push 2023-01 | Older React styles | Code may be adapted with notice; check provenance |
| [Segno + qrcode-artistic](https://github.com/heuer/segno) | BSD-3-Clause | 1.6.6 (2025-03) / 3.0.2 (2023-11) | Python, artistic/animated | Inspiration |
| [python-qrcode](https://github.com/lincolnloop/python-qrcode) | BSD-style | 8.3.1 (2026-12) | Python | Not applicable |
| [Awesome-qr.js](https://github.com/sumimakito/Awesome-qr.js) | Apache-2.0 | 2.1.5-rc.0 (2021-10) | Background-image codes | Inspiration; stale |
| [amazing-qr (amzqr)](https://github.com/x-hw/amazing-qr) | GPL-3.0 | 0.1.0 (2026-08) | Picture/GIF codes | Inspiration only |
| [rsc/qr](https://github.com/rsc/qr) | BSD-3-Clause | push 2022-10 | QArt reference (Go) | Port source if needed |
| [QuickChart (API)](https://github.com/typpo/quickchart) | AGPL-3.0 | push 2026-10 | Styles, centre image, caption | Do not integrate |

**Why no hosted API:** the payload (which may hold Wi-Fi passwords or contacts) would leave the browser, and the app would stop working offline. QuickChart's pricing page lists a rate-limited free Community tier and a $40/month Professional tier with 10,000 images/month and no rate limit (QuickChart, n.d.-b). It can be self-hosted under AGPL-3.0, which adds a service to operate. I did not survey other commercial APIs.

## 7. Top 5 next variants

**Scoring:** value = differentiation (1-5) + user usefulness (1-5); cost = effort (S=1, M=2, L=3, XL=5) + scan risk (Low=0, Med=1, High=2). A range counts at its higher step. Rank by value ÷ cost; ties go to the higher differentiation. Pixel Art is scored on the path that does not depend on the unlicensed engine (port from `rsc/qr`, effort L). These are judgement scores.

**Prerequisite (not ranked), S-M: a Classic scan gate.** Run `isReadable` on Classic output and show pass/warn; add contrast and margin warnings. It needs one fix first: `raster()` paints no background, and jsQR builds greyscale from RGB only, ignoring alpha. With `background: none`, transparent pixels read as black. Composite onto the intended background colour (ask the user, default white) before decoding. Files: `App.tsx`, `core/doodle/scanCheck.ts` (move to `core/qr/`). Test SVGs with uploaded logos too. Optionally add `zxing-wasm` as a second decoder.

| Rank | Variant | Value | Cost | Score | Files | Dependency | Gate |
|---|---|---|---|---|---|---|---|
| 1 | **Poster** (frames, cards, CTA) | 2+5=7 | 2+0=2 | 3.5 | new `core/qr/frame.ts`, `App.tsx`, `styles.css` (non-square PNG export) | none | Adapted gate (below) |
| 2 | **Gradient** (linear/radial presets, dark stops only) | 2+4=6 | 1+1=2 | 3.0 | `types.ts`, `validator.ts`, `svg.ts`, `App.tsx` | none | Contrast per stop + decode |
| 3 | **Fluid** (connected modules + unified eyes, item B bundled) | 3+4=7 | 2+1=3 | 2.3 | new `core/qr/modules.ts`, `svg.ts`, `types.ts`, `validator.ts`, `App.tsx` | none | Decode all presets |
| 4 | **Pixel Art (QArt)** | 5+3=8 | 3+1=4 | 2.0 | new `core/qart/` (target/weight, solver, worker), `App.tsx` | none; port of `rsc/qr` (BSD-3) | Decode match |
| 5 | **Photo Halftone** | 4+4=8 | 3+1=4 | 2.0 | new `core/halftone/`, `validator.ts`, `App.tsx` | none | Decode; reject with guidance |

Gate notes: `isReadable` assumes a square image rendered at `modules × 10` pixels. A non-square Poster would be letterboxed with fewer pixels per module, so check the QR region at that scale and also the full composition. For the existing solver, "decode match" means equality after scheme/host case normalisation (`canonical()`), because it upper-cases scheme and host.

If the Doodle QR author grants permission, Pixel Art can reuse `engine/qr.js`: effort drops to M, cost to 3, score to 2.7, and it moves to third.

Suggested order: scan gate, then ranks 1-5. Next candidates: circular outline, animated SVG.

## 8. Limits of this research

- No style was prototyped or scanned with real phones. Before release, test printed and on-screen samples on current iOS and Android cameras.
- Most peer-reviewed work found concerns generating aesthetic codes. The grey-tone study (Cvitić & Pibernik, 2014) is the exception, on old phones. I found none comparing current commercial styles for scan rate, and none on animated codes. Searches were brief, not a systematic review.
- Journal quartile rankings (Q1) were not verified. Journal papers, conference papers, preprints, standards and vendor documentation are different grades of evidence.
- Some papers were checked through abstracts and bibliographic records only, not full text.
- On consumer response, Okazaki et al. (2019) found that curiosity, visual complexity and brand fit jointly affect scan intention: more decoration is not automatically better. Their stimuli were QR code advertisements, not these styles.

## 9. References

Access notes: automated requests to the ISO page and the ACM DOI returned HTTP 403 (bot blocking), and IEEE DOIs returned HTTP 202 without a page body. Those records were checked through Crossref, OpenAlex abstracts or search results.

antfu. (n.d.). *qrcode-toolkit* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/antfu/qrcode-toolkit

Arman [@codingwitharman]. (n.d.). *Doodle QR* [Web application]. Retrieved January 1, 2027, from https://qr.arman.wtf/

bitjson. (n.d.). *qr-code* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/bitjson/qr-code

Chu, H.-K., Chang, C.-S., Lee, R.-R., & Mitra, N. J. (2013). Halftone QR codes. *ACM Transactions on Graphics, 32*(6). Retrieved January 1, 2027, from https://doi.org/10.1145/2508363.2508408

CompVis. (2022). *CreativeML Open RAIL-M license*. Retrieved January 1, 2027, from https://huggingface.co/spaces/CompVis/stable-diffusion-license/raw/main/license.txt

Cox, R. (2012, April 12). *QArt codes*. research!rsc. Retrieved January 1, 2027, from https://research.swtch.com/qart

Cox, R. (n.d.). *qr* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/rsc/qr

CPunisher. (n.d.). *react-qrbtf* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/CPunisher/react-qrbtf

Cvitić, F., & Pibernik, J. (2014). Decoding different patterns in various grey tones incorporated in the QR code. *Acta Graphica, 25*(1-2), 11-22. Retrieved January 1, 2027, from https://hrcak.srce.hr/file/203711

DENSO WAVE. (n.d.-a). *FAQ*. Retrieved January 1, 2027, from https://www.qrcode.com/en/faq.html

DENSO WAVE. (n.d.-b). *Error correction feature*. Retrieved January 1, 2027, from https://www.qrcode.com/en/about/error_correction.html

DENSO WAVE. (n.d.-c). *Point for determining the code area*. Retrieved January 1, 2027, from https://www.qrcode.com/en/howto/code.html

DENSO WAVE. (n.d.-d). *About the patent*. Retrieved January 1, 2027, from https://www.qrcode.com/en/patent.html

Garateguy, G. J., Arce, G. R., Lau, D. L., & Villarreal, O. P. (2014). QR images: Optimized image embedding in QR codes. *IEEE Transactions on Image Processing, 23*(7), 2842-2853. Retrieved January 1, 2027, from https://doi.org/10.1109/TIP.2014.2321501

Heuer, L. (n.d.). *Artistic QR codes*. Segno documentation. Retrieved January 1, 2027, from https://segno.readthedocs.io/en/latest/artistic-qrcodes.html

International Organization for Standardization. (2024). *Information technology — Automatic identification and data capture techniques — QR code bar code symbology specification* (ISO/IEC 18004:2024). Retrieved January 1, 2027, from https://www.iso.org/standard/83389.html

Kamnounsing, P., Sumongkayothin, K., Siritanawan, P., & Kotani, K. (2024). Adversarial halftone QR code. *IEEE Access, 12*, 126729-126737. Retrieved January 1, 2027, from https://doi.org/10.1109/ACCESS.2024.3405408

kozakdenys. (n.d.). *qr-code-styling* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/kozakdenys/qr-code-styling

Latent Cat. (n.d.). *QRBTF* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/latentcat/qrbtf

Liao, J.-W., Wang, W., Wang, T.-S., Peng, L.-X., Weng, J.-H., Chou, C.-F., & Chen, J.-C. (2025). DiffQRCoder: Diffusion-based aesthetic QR code generation with scanning robustness guided iterative refinement. In *2025 IEEE/CVF Winter Conference on Applications of Computer Vision* (pp. 5916-5925). Retrieved January 1, 2027, from https://doi.org/10.1109/WACV61041.2025.00577

Lin, S.-S., Hu, M.-C., Lee, C.-H., & Lee, T.-Y. (2015). Efficient QR code beautification with high quality visual content. *IEEE Transactions on Multimedia, 17*(9), 1515-1524. Retrieved January 1, 2027, from https://doi.org/10.1109/TMM.2015.2437711

Lin, Y.-H., Chang, Y.-P., & Wu, J.-L. (2013). Appearance-based QR code beautifier. *IEEE Transactions on Multimedia, 15*(8), 2198-2207. Retrieved January 1, 2027, from https://doi.org/10.1109/TMM.2013.2271745

MDN. (n.d.). *SVG animation with SMIL*. Retrieved January 1, 2027, from https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_animation_with_SMIL

Monster Labs. (n.d.). *ControlNet QR code monster v2 for SD-1.5* [Model card]. Hugging Face. Retrieved January 1, 2027, from https://huggingface.co/monster-labs/control_v1p_sd15_qrcode_monster

nimiq. (n.d.). *qr-creator* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/nimiq/qr-creator

Okazaki, S., Navarro, A., Mukherji, P., & Plangger, K. (2019). The curious versus the overwhelmed: Factors influencing QR codes scan intention. *Journal of Business Research, 99*, 498-506. Retrieved January 1, 2027, from https://doi.org/10.1016/j.jbusres.2017.09.034

QuickChart. (n.d.-a). *QR code API*. Retrieved January 1, 2027, from https://quickchart.io/documentation/qr-codes/

QuickChart. (n.d.-b). *Pricing*. Retrieved January 1, 2027, from https://quickchart.io/pricing/

Su, H., Niu, J., Liu, X., Li, Q., Wan, J., Xu, M., & Ren, T. (2021). ArtCoder: An end-to-end method for generating scanning-robust stylized QR codes. In *2021 IEEE/CVF Conference on Computer Vision and Pattern Recognition* (pp. 2277-2286). Retrieved January 1, 2027, from https://doi.org/10.1109/CVPR46437.2021.00231

World Wide Web Consortium. (2024). *Web Content Accessibility Guidelines (WCAG) 2.2*. Retrieved January 1, 2027, from https://www.w3.org/TR/WCAG22/

Wu, G., Liu, X., Jia, J., Cui, X., & Zhai, G. (2024). Text2QR: Harmonizing aesthetic customization and scanning robustness for text-guided QR code generation. In *2024 IEEE/CVF Conference on Computer Vision and Pattern Recognition* (pp. 8456-8465). Retrieved January 1, 2027, from https://doi.org/10.1109/CVPR52733.2024.00808

x-hw. (n.d.). *amazing-qr* [Computer software]. GitHub. Retrieved January 1, 2027, from https://github.com/x-hw/amazing-qr

Xie, Y., Jiang, B., Li, J., Li, N., Chen, B., Dai, T., Peng, Y., & Xia, S.-T. (2024). GladCoder: Stylized QR code generation with grayscale-aware denoising process. In *Proceedings of the Thirty-Third International Joint Conference on Artificial Intelligence* (pp. 7780-7787). Retrieved January 1, 2027, from https://doi.org/10.24963/ijcai.2024/861

Xu, M., Su, H., Li, Y., Li, X., Liao, J., Niu, J., Lv, P., & Zhou, B. (2018). *Stylize aesthetic QR code* [Preprint]. arXiv. Retrieved January 1, 2027, from https://arxiv.org/abs/1803.01146

Xu, M., Su, H., Li, Y., Li, X., Liao, J., Niu, J., Lv, P., & Zhou, B. (2019). Stylized aesthetic QR code. *IEEE Transactions on Multimedia, 21*(8), 1960-1970. Retrieved January 1, 2027, from https://doi.org/10.1109/TMM.2019.2891420

### Software registry data
Versions, dates and licences in section 6 were read from the GitHub REST API (`https://api.github.com/repos/{owner}/{repo}`), the npm registry (`https://registry.npmjs.org/{package}`) and PyPI (`https://pypi.org/pypi/{package}/json`).
