# QR Shape Studio: SEO audit

Site: <https://qr.glassgallery.my.id/>. Audited 2027-01-02 (Asia/Jakarta) against commit `b75d806`. A local build reproduced the live bundle name (`index-CUcwkmNQ.js`), so production matches that commit. This report changes no code or configuration.

## 1. Summary

**Nothing observed blocks indexing.** `/` returns 200 to a normal and a Googlebot user agent, there is no `noindex` or `X-Robots-Tag`, robots.txt allows all, and HTTP redirects to HTTPS with a 301. A user-agent test does not prove how real Googlebot is treated, and index status is unknown without Search Console.

The weaknesses are discoverability and presentation:

1. The page has a two-word brand title, no description, no canonical, no social tags and no structured data.
2. The HTML body is an empty `<div id="root">`. The rendered page has about 157 words, almost all control labels, and no outbound links.
3. Every unknown URL returns 200 with the app (soft 404), including `/og-image.png`, `/favicon.ico`, `/apple-touch-icon.png` and `/sw.js`.
4. Mobile layout shift is over the Core Web Vitals limit (CLS 0.118 to 0.27; limit 0.1).

### Priority list

- **P0-1** Metadata, canonical, social tags, preview image.
- **P0-2** Real 404s, then purge the Cloudflare cache.
- **P0-3** Static, crawlable content and links.
- **P1-1** JSON-LD. **P1-2** Mobile CLS. **P1-3** Icons and manifest. **P1-4** Cache headers. **P1-5** Sitemap `lastmod`. **P1-6** Search Console.
- **P2** Bundle splitting, HSTS, fonts, more pages, Indonesian version.

## 2. Method and limits

- HTTP checks with `curl`; container and Caddy configuration read-only; source review; build into a temporary directory with a source map.
- Lab measurements with the Chromium already on the host. Mobile: 412×823, 4× CPU slowdown, 150 ms latency, 200,000 B/s down. Desktop: 1350×940, no throttling. Three runs each; medians below.
- PageSpeed Insights API returned 429. There is no field data (CrUX), Search Console or keyword-volume data. **Lab numbers are not Core Web Vitals pass/fail results**, which use the 75th percentile of real visits (web.dev, n.d.-a). INP was not measured.
- The audit host's DNS blocks `static.cloudflareinsights.com`, so lab runs exclude the analytics beacon. The resulting console error is local, not a site bug.
- The P0-2 nginx configuration was tested with nginx 1.30.9 (fetched with `nix run`) on a localhost port against a temporary build. The image uses nginx 1.27, so still run `nginx -t` there.
- Sources are official documentation. No peer-reviewed literature was consulted.

## 3. Current state

### Crawl and transport

| Check | Observed | Verdict |
|---|---|---|
| `http://` | 301 to `https://…/` | Good |
| `www.qr.glassgallery.my.id` | Does not resolve | Fine; do not add it |
| `/index.html` | 200, duplicate of `/` | Redirect (P0-2) |
| `//` | 200, duplicate of `/` | Canonical covers it |
| Unknown paths | 200 `text/html` | Fix |
| Missing `/assets/*` | 404 | Good |
| `/robots.txt` | `Allow: /` plus Sitemap line | Good |
| `/sitemap.xml` | One URL; `lastmod` is always today | Fix (P1-5) |
| Compression | JS 512,703 B raw, 186,447 gzip, 174,321 br | Good |
| Hashed assets | Two `Cache-Control` headers, 1 year, immutable | Tidy up |
| HTML | No `Cache-Control`; Cloudflare `DYNAMIC` | Set `no-cache` |
| HSTS | Absent | P2 |
| HTTP/3 | Advertised (`alt-svc`) | Good |

**robots.txt and sitemap.xml do not come from this repository.** The shared Cloudflare Worker (`hub` project, `seo-worker.js`) serves both. At the origin, `/robots.txt` returns the app's HTML. Adding `public/robots.txt` or `public/sitemap.xml` here would not change what production serves.

Cloudflare also rewrites the HTML: Cloudflare Fonts replaces the Google Fonts links with inline CSS, Web Analytics injects a beacon, and Speed Brain adds a speculation-rules header.

### Metadata and assets

| Item | Now |
|---|---|
| Title | `QR Shape Studio` |
| Description, canonical, Open Graph, Twitter, JSON-LD | None |
| `lang` | `en` (correct) |
| Icons | One SVG favicon; no PNG or apple-touch icon |
| Manifest | One SVG icon marked `any maskable`; description says "local web application" |
| `theme-color` / `background_color` | `#111827` / `#F8FAFC`; the page background is `#e8e0d0` |
| Service worker | None. Not needed for SEO |
| `<img>` dimensions | No content images; the one preview thumbnail is a mobile-only data URI |

### On-page structure and remaining items

- **Headings:** one H1, which is only the brand name. The H2s are "Preview" and "Settings"; the other group titles are `legend` elements. No heading says what the site does. P0-1 (title) and P0-3 (H2 and H3) address this without changing the app's H1.
- **Help content:** all help texts from `content.ts` are in the rendered DOM even while closed (17 popover panels in the default view; `HelpTip.tsx`). They are absent from the raw HTML, hidden by default, tied to controls and limited to the controls currently shown. Do not rely on them as page content; P0-3 puts the key facts in visible text.
- **Internal links:** the only link is the skip link. No source credit, repository or parent-site link is visible.
- **Trailing slash:** there is one route. No slash redirect is needed; under P0-2, `/foo/` returns 404. `//` still returns 200 because nginx merges slashes, and the canonical tag covers it.
- **Meta robots:** none is present and none is needed, since `index, follow` is the default (Google, n.d.-l).

### Performance (lab, medians)

Thresholds are from web.dev (n.d.-a).

| Metric | Mobile | Desktop | "Good" threshold |
|---|---|---|---|
| FCP and LCP (the H1) | 2.31 s | 0.70 s | LCP ≤ 2.5 s |
| CLS | 0.118 | 0.0003 | ≤ 0.1 |
| Blocking time from long tasks | 1,074 ms | 84 ms | Lab proxy only |

A second run measured CLS 0.14 at 412×900 and 0.27 at 768×900.

LCP is close to the limit because nothing paints until the JavaScript runs. Fonts are not the cause: CSS is inline and only one 28 kB WOFF2 loads, with `font-display: swap`.

Bundle composition (minified, approximate): `react-dom` 181 kB, `jsqr` 130 kB, `App.tsx` 33 kB, `qrcode` 24 kB, and roughly 75 kB of doodle engine code.

## 4. P0

### P0-1. Metadata and social preview

**File: `index.html`.** Replace `<title>` and add the rest inside `<head>`.

```html
<title>QR Shape Studio: Custom QR Code Generator with Shapes and Art</title>
<meta name="description" content="Make QR codes with custom shapes, colours, logos, photos and hand-drawn art. Each design is scan-checked in your browser. Export SVG or PNG." />
<link rel="canonical" href="https://qr.glassgallery.my.id/" />

<meta property="og:type" content="website" />
<meta property="og:site_name" content="QR Shape Studio" />
<meta property="og:locale" content="en_US" />
<meta property="og:url" content="https://qr.glassgallery.my.id/" />
<meta property="og:title" content="QR Shape Studio: custom and artistic QR codes" />
<meta property="og:description" content="Shapes, gradients, logos, photo halftone, pixel art and doodle styles, with a scan check before export." />
<meta property="og:image" content="https://qr.glassgallery.my.id/og-image.png" />
<meta property="og:image:type" content="image/png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Examples of QR Shape Studio styles: shaped, connected, halftone and hand-drawn QR codes." />

<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image:alt" content="Examples of QR Shape Studio styles: shaped, connected, halftone and hand-drawn QR codes." />
```

- X reads the Open Graph title, description and image when the `twitter:` equivalents are absent, so they are not repeated (X, n.d.; Open Graph protocol, n.d.).
- A canonical link is a strong signal for the preferred URL (Google, n.d.-c). Titles and descriptions should be concise and specific (Google, n.d.-g, n.d.-h).
- **No `keywords` meta tag.** Google Search does not use it (Google, n.d.-e).
- **New file `public/og-image.png`:** 1200×630 PNG, well under 1 MB (X's limit is 5 MB, and it does not accept SVG; X, n.d.). Use real exports from the app, each tested with a phone and pointing at the site. Keep the name and codes away from the edges. Do not include someone else's artwork or logo. Update the `alt` text to match what the image shows.

**Accept when:** `curl -s https://qr.glassgallery.my.id/` shows exactly one title, description and canonical; `curl -sI …/og-image.png` returns `200 image/png`; a link pasted into WhatsApp, Telegram, LinkedIn or X shows the large card.

### P0-2. Real 404 responses

The app has one route, so the SPA fallback is unnecessary.

**File: `nginx.conf`** (tested as described in section 2; `/` 200, unknown paths and `/foo/` 404, `/index.html` 301 to `/`, query strings preserved).

```nginx
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;
    absolute_redirect off;

    # Match the client's URL only, so the internal index lookup cannot loop.
    if ($request_uri ~ "^/index\.html(\?|$)") {
        return 301 /$is_args$args;
    }

    location = / {
        add_header Cache-Control "no-cache";
        try_files /index.html =404;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    location / {
        add_header Cache-Control "public, max-age=3600";
        try_files $uri =404;
    }
}
```

- `absolute_redirect off` stops nginx, which sees plain HTTP behind Caddy, from sending an `http://` location.
- `add_header` without `always` skips 404 responses, so a missing asset is never marked immutable (nginx, n.d.).
- Compression stays with Caddy and Cloudflare. Security headers stay with Caddy.

**Purge step (required).** On 2027-01-02, `/og-image.png`, `/apple-touch-icon.png`, `/favicon.ico` and `/sw.js` were cache HITs containing HTML. After deploying, purge those URLs and every new icon URL in Cloudflare, or the new files may keep appearing as HTML. Purge before sharing the link anywhere, because social platforms keep their own caches too.

**Accept when:**

```sh
B=https://qr.glassgallery.my.id
curl -s -o /dev/null -w '%{http_code}\n' $B/                  # 200
curl -s -o /dev/null -w '%{http_code}\n' $B/does-not-exist    # 404
curl -s -o /dev/null -w '%{http_code}\n' $B/sw.js             # 404
curl -sI $B/index.html | grep -iE '^(HTTP|location)'          # 301, /
curl -sI "$B/?utm_source=test" | head -1                      # 200
```

### P0-3. Static, crawlable content and links

Google can render JavaScript, but rendering is queued (Google, n.d.-b), and many social and AI fetchers do not run it. The page also gives searchers little beyond control labels. Add a short section that helps a visitor (Google, n.d.-k) and is present in the raw HTML.

**File: `index.html`**, immediately **after** `<div id="root"></div>` (React replaces anything inside it). Keep the app's H1 as the only H1.

```html
<section class="about" aria-labelledby="about-heading">
  <div class="workspace">
  <h2 id="about-heading">Custom QR codes that you can check before you print</h2>
  <p>QR Shape Studio turns a link or text into a styled QR code. The code is generated in your browser,
     read back with a test decoder, and then offered as SVG or PNG. Free to use, no sign-up.</p>

  <h3>Six styles</h3>
  <ul>
    <li><strong>Classic:</strong> square, rounded, circle, diamond or custom dots, eye shapes, gradients and a centre logo.</li>
    <li><strong>Fluid:</strong> connected modules with unified corner eyes.</li>
    <li><strong>Pixel Art:</strong> your image solved into the code modules.</li>
    <li><strong>Photo Halftone:</strong> your photo as texture behind the data.</li>
    <li><strong>Doodle:</strong> a hand-drawn marker page.</li>
    <li><strong>Icons:</strong> a grid of flat-colour icons.</li>
  </ul>

  <h3>How to make one</h3>
  <ol>
    <li>Pick a style.</li>
    <li>Enter the link or text.</li>
    <li>Adjust shapes and colours until the scan check passes.</li>
    <li>Export SVG for print or PNG for screens, then test with a real phone.</li>
  </ol>

  <h3>Scanning tips</h3>
  <p>Use a dark code on a light, plain background. Keep an empty margin of at least 4 modules.
     With a logo, use error correction H. The scan check is not a guarantee.</p>

  <footer>
    <p>Doodle and Icons styles are adapted from <a href="https://qr.arman.wtf/">Doodle QR</a>
       by <a href="https://x.com/codingwitharman">@codingwitharman</a>.</p>
    <p><a href="https://github.com/1999AZZAR/qr-shape-studio">Source code (MIT)</a> ·
       <a href="https://glassgallery.my.id/">More from GlassGallery</a></p>
    <p>QR Code is a registered trademark of DENSO WAVE INCORPORATED.</p>
  </footer>
  </div>
</section>
```

**File: `src/styles.css`**

```css
#root { min-height: 100vh; }   /* stops the section painting first and then jumping down */
.about { padding: var(--space-8); line-height: 1.6; }
@media (max-width: 980px) { .about { padding: var(--space-4); } }
.about p, .about li { max-width: 70ch; }
```

Tested by injecting this HTML and CSS, with the P1-2 rule, into the live page at 412, 768 and 1350 px: one H1, no horizontal overflow, gutters aligned with the app, CLS below 0.002. The section is outside the app's `<main>`, so it has its own `aria-labelledby`.

- Also add a footer link from `https://glassgallery.my.id/projects` to this site (separate repository). It is the most natural internal link this subdomain can get.
- The text states features found in the README, `src/help/content.ts` and `src/App.tsx`. Recheck it when features change.
- "Generated in your browser" holds for the app code (no `fetch`, `XMLHttpRequest` or `sendBeacon` in `src`). Do **not** write "no tracking": Cloudflare Web Analytics is active.
- An earlier repository note (`docs/creative-qr-research.md`) found no licence grant for Doodle QR. A credit link is not permission, and promoting the site raises the exposure. Ask the author.
- Do not hide this section with CSS or stuff it with keyword variants.

**Accept when:** `curl -s` of `/` contains the H2 and all four links; the rendered DOM still has one H1; CLS does not increase.

## 5. P1

### P1-1. Structured data

**File: `index.html`**, inside `<head>`. Publish after P0-3 so the marked-up facts are visible on the page.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://qr.glassgallery.my.id/#website",
      "url": "https://qr.glassgallery.my.id/",
      "name": "QR Shape Studio",
      "alternateName": "QR Studio",
      "inLanguage": "en"
    },
    {
      "@type": "WebApplication",
      "@id": "https://qr.glassgallery.my.id/#app",
      "url": "https://qr.glassgallery.my.id/",
      "name": "QR Shape Studio",
      "description": "Make QR codes with custom shapes, colours, logos, photos and hand-drawn art, with a scan check before export.",
      "applicationCategory": "DesignApplication",
      "operatingSystem": "Any",
      "browserRequirements": "Requires JavaScript",
      "isAccessibleForFree": true,
      "image": "https://qr.glassgallery.my.id/og-image.png",
      "offers": { "@type": "Offer", "price": 0, "priceCurrency": "USD" },
      "isPartOf": { "@id": "https://qr.glassgallery.my.id/#website" }
    }
  ]
}
</script>
```

| Type | Recommendation |
|---|---|
| `WebSite` | Add. It is the most important way to state a preferred site name, and subdomains are supported (Google, n.d.-f). |
| `WebApplication` | Add for entity clarity. **Not eligible for the software-app rich result**: Google also requires a genuine `aggregateRating` or `review`. Never invent either (Google, 2026, n.d.-j). |
| `FAQPage` | Skip. Google stopped showing FAQ rich results on 2026-05-07 (Google, n.d.-a). |
| `HowTo` | Skip. Google retired HowTo rich results in 2023 (Google, 2023). |
| `Organization` / `Person` | Optional `author` on the application, linking to the portfolio. The owner chooses the public name. Do not present GlassGallery as a registered organization unless it is one. |

**Accept when:** the Schema Markup Validator reports no errors. The Rich Results Test is expected to report the missing rating for the app; that is not a defect to fix with made-up data.

### P1-2. Mobile layout shift

Cause: below 980 px the empty preview has no height, so the panels under it jump when the first code renders. Reserving space with `aspect-ratio` is the standard remedy (web.dev, n.d.-b).

**File: `src/styles.css`** (after the existing `.preview` rules)

```css
@media (max-width: 980px) {
  .preview:empty::before {
    content: "";
    width: min(100%, 496px);
    aspect-ratio: 1;
  }
}
```

Tested by injecting the rule into the live CSS: CLS fell from 0.14 to 0 at 412 px and from 0.27 to 0.0001 at 768 px. Stack and Wide posters were not clipped. It applies only while the preview is empty. Not tested: the Circle poster, image-upload states and real devices.

**Accept when:** mobile lab CLS is below 0.1 at 360, 412 and 768 px.

### P1-3. Icons and manifest

Create from `favicon.svg`: `public/apple-touch-icon.png` (180×180, opaque), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (artwork inside a centred circle of radius 40% of the width, background to the edges; web.dev, n.d.-c), and optionally `favicon.ico` (48×48).

**File: `index.html`**

```html
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta name="theme-color" content="#e8e0d0" />
```

**File: `public/manifest.json`**

```json
{
  "id": "/",
  "name": "QR Shape Studio",
  "short_name": "QR Studio",
  "description": "Make custom and artistic QR codes with a scan check before export.",
  "lang": "en",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "background_color": "#e8e0d0",
  "theme_color": "#e8e0d0",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" },
    { "src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml" }
  ]
}
```

The 192 px and 512 px icons also meet the install criteria (web.dev, n.d.-d). Favicons must be square (Google, n.d.-i).

**Accept when:** Chrome DevTools → Application shows no manifest errors and the maskable preview is not cropped.

### P1-4. Cache headers

Covered by the P0-2 configuration: one `Cache-Control` on assets, `no-cache` on HTML, one hour on unhashed files.

**Accept when:** `curl -sI` on an asset shows a single `cache-control` line and `/` shows `no-cache`. Cloudflare's Browser Cache TTL setting can override origin values, so check the public URL.

### P1-5. Accurate sitemap date (outside this repository)

The Worker sets `lastmod` to the current date on each request. Google uses `lastmod` only when it is consistently accurate, and ignores `priority` and `changefreq` (Google, n.d.-d). In `seo-worker.js`, subdomain sitemap branch:

```js
sitemap.push('  <url><loc>https://' + host + p + '</loc></url>');
```

The Worker serves several subdomains, so this affects all that use the generated branch. Its apex branch already omits `lastmod` for this reason. Add a date later only if it comes from a real release.

**Accept when:** `curl -s …/sitemap.xml` has one canonical `<loc>` and no generated date.

### P1-6. Measurement

- Verify a Search Console **domain property** for `glassgallery.my.id` (or confirm one exists), submit `https://qr.glassgallery.my.id/sitemap.xml`, and run URL Inspection on `/`. Optionally add Bing Webmaster Tools.
- Cloudflare Web Analytics (Cloudflare, n.d.-c) is already injected; it does not need a second analytics tool. Review its Web Vitals panel after two to four weeks for field LCP, INP and CLS. Add one sentence about it in the footer, for example "Visits are counted with Cloudflare Web Analytics."
- Do not send QR content, filenames or logos to any analytics service.

## 6. P2

### Bundle

The 500 kB message is a build warning, not a ranking rule; about 174 kB travels over brotli. The real cost is parse and execution on slow phones. **Profile before and after**: the 1 s of mobile blocking was not attributed to any one module.

1. **Doodle and Icons.** `App.tsx` statically imports from `core/doodle/generate.ts`, which statically imports the engine barrel, so changing one import is not enough. Move what is needed at startup (`ART_INKS`, `ART_ROUNDS`, `defaultMessage`, `hostOf`, `normalizeQRText`) into a module with no engine imports. Import `writable` from `engine/words.js`. Load `generateArt` and `renderArtSvg` with `import()` when either style is selected. Lazy-load QArt, halftone and poster modules the same way.
2. **Scan check.** In `src/core/scan/check.ts`, load `jsqr` with `await import("jsqr")`; `generate.ts` also pulls it in through `isReadable`. It is needed for the first scan, so this moves the bytes off the first paint but does not remove them. `isReadable` becomes asynchronous, so update its callers, the doodle worker and tests.
3. Handle failed chunk loads after a redeploy (`vite:preloadError`).
4. Do not just raise `chunkSizeWarningLimit`.

**Accept when:** tests pass, every style still exports, initial JS is smaller, and mobile LCP is no worse.

### HSTS

Add to this host only, in `shared-caddy/conf.d/qr.caddy`, not in the shared `common` snippet:

```caddy
header Strict-Transport-Security "max-age=31536000"
```

Start with a short `max-age` such as 300, because browsers keep enforcing HTTPS until it expires (Cloudflare, n.d.-b). Do not add `includeSubDomains` or `preload`. Validate with `svcctl check`, then confirm the header reaches the public URL.

### Fonts

Production already serves the font from its own zone through Cloudflare Fonts (Cloudflare, n.d.-a), so this is not urgent. Self-hosting the WOFF2 would remove the dependency on that feature and stop non-Cloudflare access from calling Google. The `preconnect` lines are already removed in production.

### Smaller items

- Delete the stock `50x.html` in the Dockerfile (`RUN rm /usr/share/nginx/html/50x.html`); it is publicly served.
- A custom `404.html` with a link home (`error_page 404 /404.html;`) helps visitors.
- No service worker is needed for search. Add one only for a real offline feature.

### Content growth and language

- Add pages only when each has its own useful content, working example and canonical, such as a logo guide, a halftone guide or a print-size guide. Then add real routes, sitemap entries and internal links. Do not generate near-duplicate keyword pages.
- An Indonesian version needs translated interface and content at its own URL (for example `/id/`), `lang="id"`, and reciprocal `hreflang` including `x-default`. Do not add `hreflang` before that exists.

The trademark line in P0-3 follows DENSO WAVE (n.d.).

## 7. Search intents (hypotheses)

No volume or ranking data was collected. Validate against Search Console queries before expanding. Large generators already compete for the generic "QR code generator"; the specific styles are the more plausible target.

| Intent | Example phrasing | Where to answer it |
|---|---|---|
| Styled codes | custom shape QR code, rounded dot QR code | Title, styles list |
| Branding | QR code with logo | Classic description, later a guide |
| Image art | QR code with picture, halftone QR code, pixel art QR code | Styles list, later a guide with real examples |
| Hand-drawn | doodle QR code | Styles list, with credit |
| Print | SVG QR code, QR code poster | How-to steps |
| Trust | will my styled QR code scan | Scanning tips |
| Indonesian | buat QR code dengan logo | Only with the Indonesian version |

Use each phrase where it reads naturally, once or twice. Claim "free" or "no sign-up" only while true.

## 8. Rollout and test plan

1. Make the repository changes on a branch. Run `npm test` and `npm run build`.
2. Build the image; run `nginx -t` in it. Deploy through the usual `svcctl` path.
3. Purge the Cloudflare URLs listed in P0-2.
4. Run the P0-2 `curl` checks, then check each new asset's content type.
5. Validate JSON-LD; test the social preview; run URL Inspection and confirm the rendered HTML contains the new section.
6. Run `e2e/a11y.mjs` and exercise all six styles, both exports and posters.
7. Run Lighthouse or PageSpeed Insights (mobile), and compare with section 3.
8. Change the Worker and HSTS separately, so each can be rolled back alone.
9. After 2 to 4 weeks, review indexing, queries and field Web Vitals.

## References

All accessed 2027-01-02.

Cloudflare. (n.d.-a). *Cloudflare Fonts*. https://developers.cloudflare.com/speed/optimization/content/fonts/

Cloudflare. (n.d.-b). *HTTP Strict Transport Security (HSTS)*. https://developers.cloudflare.com/ssl/edge-certificates/additional-options/http-strict-transport-security/

Cloudflare. (n.d.-c). *Cloudflare Web Analytics*. https://developers.cloudflare.com/web-analytics/about/

DENSO WAVE. (n.d.). *FAQ*. QRcode.com. https://www.qrcode.com/en/faq.html

Google. (2023, August). *Changes to HowTo and FAQ rich results*. Google Search Central Blog. https://developers.google.com/search/blog/2023/08/howto-faq-changes

Google. (2026). *Software app (SoftwareApplication) structured data* (updated September 8, 2026). https://developers.google.com/search/docs/appearance/structured-data/software-app

Google. (n.d.-a). *Latest Google Search documentation updates*. https://developers.google.com/search/updates

Google. (n.d.-b). *Understand the JavaScript SEO basics*. https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics

Google. (n.d.-c). *How to specify a canonical URL*. https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls

Google. (n.d.-d). *Build and submit a sitemap*. https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap

Google. (n.d.-e). *Meta tags and attributes that Google supports*. https://developers.google.com/search/docs/crawling-indexing/special-tags

Google. (n.d.-f). *Site names in Google Search*. https://developers.google.com/search/docs/appearance/site-names

Google. (n.d.-g). *Influencing your title links*. https://developers.google.com/search/docs/appearance/title-link

Google. (n.d.-h). *Control your snippets in search results*. https://developers.google.com/search/docs/appearance/snippet

Google. (n.d.-i). *Define a favicon to show in search results*. https://developers.google.com/search/docs/appearance/favicon-in-search

Google. (n.d.-j). *General structured data guidelines*. https://developers.google.com/search/docs/appearance/structured-data/sd-policies

Google. (n.d.-k). *Creating helpful, reliable, people-first content*. https://developers.google.com/search/docs/fundamentals/creating-helpful-content

Google. (n.d.-l). *Robots meta tag, data-nosnippet, and X-Robots-Tag specifications*. https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag

nginx. (n.d.). *Module ngx_http_headers_module*. https://nginx.org/en/docs/http/ngx_http_headers_module.html

Open Graph protocol. (n.d.). *The Open Graph protocol* (consulted through search excerpts; the site did not load from the audit host). https://ogp.me/

web.dev. (n.d.-a). *Web Vitals*. https://web.dev/articles/vitals

web.dev. (n.d.-b). *Optimize Cumulative Layout Shift*. https://web.dev/articles/optimize-cls

web.dev. (n.d.-c). *Adaptive icon support in PWAs with maskable icons*. https://web.dev/articles/maskable-icon

web.dev. (n.d.-d). *What does it take to be installable?* https://web.dev/articles/install-criteria

X. (n.d.). *Cards markup* (consulted through search excerpts). https://developer.x.com/cards/markup
