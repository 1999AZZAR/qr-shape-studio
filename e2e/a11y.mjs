// Browser accessibility checks. Needs an existing playwright-core and Chromium; installs nothing.
//   PLAYWRIGHT_CORE=/path/to/playwright-core CHROME_PATH=/path/to/chrome BASE_URL=http://127.0.0.1:4199/ node e2e/a11y.mjs
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import QRCode from "qrcode";

const { PLAYWRIGHT_CORE, CHROME_PATH, BASE_URL = "http://127.0.0.1:4199/", SHOTS_DIR } = process.env;
if (!PLAYWRIGHT_CORE || !CHROME_PATH) {
  throw new Error("Set PLAYWRIGHT_CORE and CHROME_PATH");
}
const { chromium } = await import(pathToFileURL(join(PLAYWRIGHT_CORE, "index.mjs")).href);
const browser = await chromium.launch({ executablePath: CHROME_PATH });

const failures = [];
let checks = 0;
const check = (ok, label) => {
  checks += 1;
  if (!ok) failures.push(label);
};
const errors = [];

async function open(viewport = { width: 1440, height: 900 }, options = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...options });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(BASE_URL);
  await page.locator(".scan-badge.pass").waitFor({ timeout: 30000 });
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const variant = (page, name) => page.locator(".variant-grid button", { hasText: name }).click();
const live = (page) => page.locator("p.sr-only[role=status]");
const verdict = async (page) => {
  await page.waitForTimeout(450);
  await page.locator(".scan-badge.pass, .scan-badge.fail").waitFor({ timeout: 60000 });
  return (await page.locator(".scan-badge.pass").count()) ? "pass" : "fail";
};
// Settings live in native disclosures; tests that reach into them open every group first.
const expandAll = (page) => page.evaluate(() => document.querySelectorAll("details.section").forEach((node) => (node.open = true)));
const frame = async (page, name) => {
  await expandAll(page);
  await page.getByRole("group", { name: "Poster frame" }).getByRole("button", { name, exact: true }).click();
};
const openPanels = (page) => page.locator(".help-panel:popover-open").count();
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAF0lEQVR4nGNkYPj/nwEPYMInOXwUAAASWwIOJ4nGkQAAAABJRU5ErkJggg==",
  "base64",
);
const file = { name: "sample.png", mimeType: "image/png", buffer: png };

async function auditHelp(page, label, { interact }) {
  const triggers = page.locator(".help-trigger");
  const count = await triggers.count();
  const viewport = page.viewportSize();
  for (let index = 0; index < count; index += 1) {
    const trigger = triggers.nth(index);
    if (!(await trigger.isVisible())) continue;
    const name = await trigger.getAttribute("aria-label");
    const id = await trigger.getAttribute("aria-controls");
    const panel = page.locator(`[id="${id}"]`);
    const tag = `${label} ${name}`;
    check(name?.startsWith("Help: "), `${tag}: accessible name`);
    check((await panel.count()) === 1, `${tag}: aria-controls resolves`);
    check((await trigger.getAttribute("type")) === "button", `${tag}: type=button`);
    check(await trigger.evaluate((node) => !node.closest("label, legend, summary")), `${tag}: outside label`);
    const size = await trigger.boundingBox();
    check(size.width >= 44 && size.height >= 44, `${tag}: 44px target`);

    await trigger.evaluate((node) => node.scrollIntoView({ block: "center" }));
    await trigger.focus();
    await page.keyboard.press("Enter");
    await panel.and(page.locator("[data-placed]")).waitFor({ timeout: 3000 });
    const box = await panel.boundingBox();
    const anchor = await trigger.boundingBox();
    check(
      box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 0.5 && box.y + box.height <= viewport.height + 0.5,
      `${tag}: panel inside viewport ${JSON.stringify(box)}`,
    );
    const overlaps =
      box.x < anchor.x + anchor.width && box.x + box.width > anchor.x && box.y < anchor.y + anchor.height - 0.5 && box.y + box.height > anchor.y + 0.5;
    check(!overlaps, `${tag}: panel covers trigger`);
    check((await trigger.getAttribute("aria-expanded")) === "true", `${tag}: expanded true`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    check((await openPanels(page)) === 0, `${tag}: Escape closes`);
    check((await trigger.getAttribute("aria-expanded")) === "false", `${tag}: expanded false`);
    check(await trigger.evaluate((node) => node === document.activeElement), `${tag}: focus on trigger after Escape`);

    if (interact) {
      await page.keyboard.press("Space");
      await page.waitForTimeout(60);
      check((await openPanels(page)) === 1, `${tag}: Space opens`);
      await panel.click();
      check((await openPanels(page)) === 1, `${tag}: click inside keeps open`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(80);
      check(await trigger.evaluate((node) => node === document.activeElement), `${tag}: Escape after inner click`);
      await page.keyboard.press("Space");
      await page.waitForTimeout(60);
      await page.keyboard.press("Tab");
      await page.waitForTimeout(60);
      check((await openPanels(page)) === 0, `${tag}: Tab away closes`);
      await trigger.click();
      await page.mouse.click(2, 2);
      await page.waitForTimeout(60);
      check((await openPanels(page)) === 0, `${tag}: outside click closes`);
    }
  }
  return count;
}

{
  const page = await open();
  const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute("content");
  check(!/maximum-scale|user-scalable/.test(viewportMeta), `viewport allows pinch zoom: ${viewportMeta}`);
  await page.context().close();
}

const counts = {};
for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 568]]) {
  const page = await open({ width, height });
  for (const name of ["Classic", "Fluid", "Pixel Art", "Halftone", "Doodle", "Icons", "Blocks", "Topo"]) {
    await variant(page, name);
    await expandAll(page);
    if (name === "Classic") {
      await button(page, "Custom").click();
      await button(page, "Linear").click();
      await page.locator("#logo-upload").setInputFiles(file);
      await frame(page, "Portrait");
    }
    if (name === "Pixel Art") await page.locator("#art-image-upload").setInputFiles(file);
    if (name === "Doodle" || name === "Icons") {
      // Doodle generation is random and may legitimately give up; the help must work either way.
      await page.locator(".svg-canvas, .error-state:not(:has-text('Drawing'))").first().waitFor({ timeout: 120000 });
    }
    if (name === "Topo" || name === "Blocks") {
      await page.locator(".scan-badge.pass, .scan-badge.fail").waitFor({ timeout: 60000 });
    }
    await page.waitForTimeout(600);
    counts[`${width} ${name}`] = await auditHelp(page, `${width} ${name}`, { interact: width === 1440 && name === "Classic" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `${width} ${name}: horizontal overflow ${overflow}`);
    check((await page.locator(".help-trigger:visible").count()) <= 7, `${width} ${name}: help stays quiet`);
    if (name === "Classic") {
      await button(page, "Rounded").first().click();
      await button(page, "Solid").click();
      await frame(page, "None");
    }
  }
  if (SHOTS_DIR) await page.screenshot({ path: join(SHOTS_DIR, `full-${width}.png`), fullPage: true });
  await page.context().close();
}

// Doodle lettering mechanism and the Topography style.
{
  const page = await open();
  await expandAll(page);
  await variant(page, "Doodle");
  await page.getByRole("group", { name: "Mechanism" }).getByRole("button", { name: "Lettering", exact: true }).click();
  check((await verdict(page)) === "pass", "lettering default scans");
  await page.waitForTimeout(300);
  const beforeLettering = await page.locator(".svg-canvas").innerHTML();
  await page.locator("#lettering-top").fill("HELLO\nWORLD");
  await page.locator("#lettering-mid").fill("custom words\nfor this code");
  await page.locator("#lettering-bot").fill("thank\nyou");
  await page.locator("#lettering-underline").uncheck();
  check((await verdict(page)) === "pass", "lettering custom phrases scan");
  await page.waitForTimeout(300);
  check((await page.locator(".svg-canvas").innerHTML()) !== beforeLettering, "lettering phrases redraw");
  await page.locator("#lettering-doodles").uncheck();
  check((await verdict(page)) === "pass", "lettering without doodles scans");
  await page.locator(".help-trigger:visible").count().then((count) => check(count <= 7, "lettering help stays quiet"));
  await page.setViewportSize({ width: 390, height: 844 });
  const letterOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(letterOverflow <= 0, `lettering mobile overflow ${letterOverflow}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("group", { name: "Mechanism" }).getByRole("button", { name: "Marker page", exact: true }).click();
  check((await verdict(page)) === "pass", "marker mechanism comes back");
  await page.context().close();
}
{
  const page = await open();
  await expandAll(page);
  await variant(page, "Topo");
  check((await verdict(page)) === "pass", "topography default scans");
  await page.waitForTimeout(300);
  const beforeTerrain = await page.locator(".svg-canvas").innerHTML();
  await button(page, "Shuffle").click();
  check((await verdict(page)) === "pass", "topography shuffle scans");
  await page.waitForTimeout(300);
  check((await page.locator(".svg-canvas").innerHTML()) !== beforeTerrain, "topography shuffle changes the terrain");
  await frame(page, "Portrait");
  check((await verdict(page)) === "pass", "topography poster scans");
  const downloads = [];
  page.on("download", (download) => downloads.push(download.suggestedFilename()));
  await button(page, "Download SVG").click();
  await page.waitForTimeout(200);
  await button(page, "Download PNG").click();
  await page.waitForTimeout(800);
  check(downloads.includes("qr-topography-poster-glassgallery.my.id.svg"), "topography SVG export name");
  check(downloads.includes("qr-topography-poster-glassgallery.my.id.png"), "topography PNG export name");
  await frame(page, "None");
  await page.getByLabel("Ink", { exact: true }).fill("#0f3d2e");
  await page.getByLabel("Paper", { exact: true }).fill("#f4f1e8");
  check((await verdict(page)) === "pass", "topography custom ink and paper scan");
  const topoSvg = await page.locator(".svg-canvas").innerHTML();
  check(topoSvg.includes("#0f3d2e") && topoSvg.includes("#f4f1e8"), "topography applies chosen colours");
  await page.context().close();
}

// Existing QR input: upload and drop images into Content, including Wi-Fi and vCard payloads.
{
  const page = await open();
  const wifiPayload = "WIFI:T:WPA;S:Café\\;Guest;P:test1234;H:false;;";
  const wifiPng = await QRCode.toBuffer(wifiPayload, { errorCorrectionLevel: "H", width: 480, margin: 4 });
  await page.locator("#qr-input-file").setInputFiles({ name: "wifi-qr.png", mimeType: "image/png", buffer: wifiPng });
  await page.waitForFunction(
    (expected) => document.querySelector("#qr-input-status")?.textContent?.includes(expected),
    "Wi-Fi network “Café;Guest”",
    { timeout: 10000 },
  );
  check((await page.locator("#qr-data").inputValue()) === wifiPayload, "import QR fills exact Wi-Fi payload");
  check((await page.locator("#qr-input-status").innerText()).includes("Wi-Fi network “Café;Guest”"), "import QR describes Wi-Fi");
  check((await verdict(page)) === "pass", "imported Wi-Fi QR scans in Classic");
  await variant(page, "Blocks");
  check((await verdict(page)) === "pass", "imported Wi-Fi QR scans in Blocks");
  await variant(page, "Classic");
  const vcardPayload = "BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nN:Lovelace;Ada;;;\nTEL:+441234567890\nEND:VCARD";
  const vcardPng = await QRCode.toBuffer(vcardPayload, { errorCorrectionLevel: "H", width: 480, margin: 4 });
  await page.locator("#qr-input-file").setInputFiles({ name: "contact.png", mimeType: "image/png", buffer: vcardPng });
  await page.waitForFunction(
    (expected) => document.querySelector("#qr-input-status")?.textContent?.includes(expected),
    "Contact card “Ada Lovelace”",
    { timeout: 10000 },
  );
  check((await page.locator("#qr-data").inputValue()) === vcardPayload, "import QR preserves vCard newlines");
  check((await verdict(page)) === "pass", "imported vCard scans");
  await page.locator("#qr-input-file").setInputFiles({ name: "blank.png", mimeType: "image/png", buffer: png });
  await page.locator("#qr-input-status.inline-error").waitFor({ timeout: 5000 });
  check((await page.locator("#qr-input-status").innerText()).includes("No QR code found"), "non-QR image explained");
  await page.evaluate(
    async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const file = new File([bytes], "drop.png", { type: "image/png" });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const target = document.querySelector(".content-field");
      target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer }));
      target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    },
    wifiPng.toString("base64"),
  );
  await page.waitForFunction(
    (expected) => document.querySelector("#qr-data")?.value === expected,
    wifiPayload,
    { timeout: 10000 },
  );
  check(true, "dropped QR image imported");
  const svgPayload = "https://example.com/from-svg";
  const svgCode = await QRCode.toString(svgPayload, { type: "svg", errorCorrectionLevel: "H", width: 480, margin: 4 });
  await page.locator("#qr-input-file").setInputFiles({ name: "link.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svgCode) });
  await page.waitForFunction(
    (expected) => document.querySelector("#qr-data")?.value === expected,
    svgPayload,
    { timeout: 10000 },
  );
  check((await page.locator("#qr-input-status").innerText()).includes("Link example.com"), "SVG QR imported");
  const invertedPayload = "WIFI:S:Inverted;T:WPA;P:test1234;;";
  const invertedPng = await QRCode.toBuffer(invertedPayload, {
    errorCorrectionLevel: "H",
    width: 480,
    margin: 4,
    color: { dark: "#f8fafc", light: "#111827" },
  });
  await page.locator("#qr-input-file").setInputFiles({ name: "inverted.png", mimeType: "image/png", buffer: invertedPng });
  await page.waitForFunction(
    (expected) => document.querySelector("#qr-data")?.value === expected,
    invertedPayload,
    { timeout: 10000 },
  );
  check(true, "inverted QR image imported");
  check((await verdict(page)) === "pass", "inverted QR import scans");
  await page.screenshot({ path: "/tmp/opencode/qr_input_ui.png", fullPage: true });
  await page.context().close();
}

// Blocks error-correction map, Transform controls and inverted colours.
{
  const page = await open();
  await expandAll(page);
  await variant(page, "Blocks");
  check((await verdict(page)) === "pass", "blocks default scans");
  const blockNote = await page.locator('[data-section="style"] .field-note').first().innerText();
  check(/data block/.test(blockNote) && /error-correction codewords/.test(blockNote), "blocks explains block metadata");
  await page.getByRole("group", { name: "Block palette" }).getByRole("button", { name: "Blueprint", exact: true }).click();
  check((await verdict(page)) === "pass", "blocks blueprint palette scans");
  await page.getByRole("group", { name: "Error correction" }).getByRole("button", { name: /^M/ }).click();
  check((await verdict(page)) === "pass", "blocks at ECC M scans");
  const blockSvg = await page.locator(".svg-canvas").innerHTML();
  check(blockSvg.includes("#1e3a8a"), "blocks uses palette colours");
  check(blockSvg.includes("woven from its data and error-correction blocks"), "blocks default uses weave look");
  await page.getByRole("group", { name: "Block look" }).getByRole("button", { name: "Tiles", exact: true }).click();
  check((await verdict(page)) === "pass", "blocks tiles look scans");
  const tileSvg = await page.locator(".svg-canvas").innerHTML();
  check(tileSvg.includes('shape-rendering="crispEdges"'), "blocks tiles uses flat rendering");
  await page.getByRole("group", { name: "Block look" }).getByRole("button", { name: "Weave", exact: true }).click();
  await frame(page, "Portrait");
  check((await verdict(page)) === "pass", "blocks poster scans");
  await page.context().close();
}
{
  const page = await open();
  await expandAll(page);
  await page.locator("#rotation").fill("10");
  await page.locator("#skew-x").fill("6");
  check((await verdict(page)) === "pass", "transformed classic scans");
  const meta = await page.locator(".proof-meta").innerText();
  check(/1024×\d+ px/.test(meta), `transformed proof uses whole pixels: ${meta}`);
  const tilted = await page.locator(".svg-canvas").innerHTML();
  check(tilted.includes("matrix("), "transform wraps artwork in a matrix");
  await button(page, "Reset transform").click();
  check((await verdict(page)) === "pass", "reset transform scans");
  await page.getByRole("button", { name: "Inverted ink", exact: true }).click();
  check((await verdict(page)) === "pass", "inverted ink scans");
  check((await page.locator(".warning").innerText()).includes("Light modules on a dark background"), "inverted colours warned");
  const downloads = [];
  page.on("download", (download) => downloads.push(download.suggestedFilename()));
  await button(page, "Download SVG").click();
  await page.waitForTimeout(150);
  await button(page, "Download PNG").click();
  await page.waitForTimeout(1000);
  check(downloads.includes("qr-classic-glassgallery.my.id.png"), "inverted PNG export works");
  await page.context().close();
}

{
  const page = await open();
  await expandAll(page);
  for (const group of ["Style", "Error correction", "Dot shape", "Eye shape (corners)", "Fill style", "Export background", "Centre logo", "Poster frame"]) {
    check((await page.getByRole("group", { name: group, exact: true }).count()) === 1, `group name ${group}`);
  }
  for (const field of ["Content", "Foreground", "Export width (px)", "Margin"]) {
    check((await page.getByLabel(field, { exact: true }).count()) === 1, `field name ${field}`);
  }
  for (const heading of ["Preview", "Settings"]) {
    check((await page.getByRole("heading", { level: 2, name: heading, exact: true }).count()) === 1, `heading ${heading}`);
  }
  check((await page.getByRole("banner").count()) === 1, "banner landmark");
  check((await page.getByRole("img", { name: /QR code/ }).count()) === 1, "one named preview image");
  const order = await page.evaluate(() => {
    const preview = document.querySelector(".preview-panel").getBoundingClientRect();
    const controls = document.querySelector(".controls").getBoundingClientRect();
    return preview.x < controls.x;
  });
  check(order, "desktop visual order matches DOM");
  await page.keyboard.press("Tab");
  check(await page.evaluate(() => document.activeElement.classList.contains("skip-link")), "skip link first");
  await page.keyboard.press("Enter");
  check(await page.evaluate(() => document.activeElement.id === "qr-data"), "skip link focuses content");

  const downloads = [];
  page.on("download", (download) => downloads.push(download.suggestedFilename()));
  const svgButton = button(page, "Download SVG");
  const pngButton = button(page, "Download PNG");
  const assertBlocked = async (why) => {
    const before = downloads.length;
    await svgButton.click({ force: true });
    await pngButton.click({ force: true });
    await page.waitForTimeout(400);
    check(downloads.length === before, `${why}: download happened`);
    check((await svgButton.getAttribute("aria-disabled")) === "true", `${why}: aria-disabled`);
    check((await svgButton.getAttribute("aria-describedby")) === "export-reason", `${why}: describedby`);
    check((await page.locator("#export-reason").innerText()).length > 0, `${why}: visible reason`);
  };

  await svgButton.click();
  await page.waitForTimeout(100);
  check((await page.locator(".export-note").innerText()).startsWith("SVG downloaded: qr-classic-"), "export note shown");
  check(await page.locator(".export-note").evaluate((node) => node.getBoundingClientRect().bottom <= innerHeight), "export note near the action");
  await page.locator("#qr-data").fill("https://example.com/changed");
  await page.waitForTimeout(700);
  check((await page.locator(".export-note").innerText()) === "", "export note cleared after edit");

  for (const [id, bad, good] of [["size", "5", "1024"], ["margin", "40", "4"]]) {
    await page.locator(`#${id}`).fill(bad);
    await page.waitForTimeout(1300);
    check((await page.locator(`#${id}`).getAttribute("aria-invalid")) === "true", `${id}: aria-invalid`);
    check((await page.locator(".svg-canvas").count()) === 1, `${id}: preview kept`);
    check((await live(page).innerText()).toLowerCase().startsWith(id === "size" ? "export width" : id), `${id}: announced`);
    await assertBlocked(`invalid ${id}`);
    await page.locator(`#${id}`).fill(good);
    await verdict(page);
  }

  const hex = page.getByLabel("Foreground hex colour");
  await hex.fill("");
  await hex.pressSequentially("#1a2b3c", { delay: 40 });
  check((await hex.inputValue()) === "#1a2b3c", "hex typed key by key");
  check((await page.locator("#foreground").inputValue()) === "#1a2b3c", "hex committed");
  await hex.fill("zzz");
  await hex.blur();
  check((await hex.inputValue()) === "zzz" && (await hex.getAttribute("aria-invalid")) === "true", "hex error kept");
  await hex.fill("#abc");
  await hex.blur();
  check((await page.locator("#foreground").inputValue()) === "#aabbcc", "short hex committed on blur");

  await hex.fill("#eeeeee");
  check((await verdict(page)) === "fail", "pale colour fails");
  await page.waitForTimeout(1300);
  check((await live(page).innerText()).startsWith("Scan check failed"), "failure announced");
  await assertBlocked("scan failure");
  await button(page, "Restore readable colours").focus();
  await page.keyboard.press("Enter");
  check((await verdict(page)) === "pass", "reset restores pass");
  check(await page.evaluate(() => document.activeElement !== document.body), "focus after reset");

  await button(page, "Custom").click();
  await page.locator("#custom-viewbox").fill("0 0 1");
  check((await page.locator("#custom-viewbox").getAttribute("aria-invalid")) === "true", "viewBox invalid");
  check((await page.locator(".svg-canvas").count()) === 1, "viewBox: preview kept");
  await page.locator("#custom-viewbox").fill("0 0 1 1");
  await page.locator("#custom-path").fill("<x>");
  check((await page.locator("#custom-path").getAttribute("aria-invalid")) === "true", "path invalid");
  await page.locator("#custom-path").fill("M0.45 0.45h0.1v0.1h-0.1z");
  check((await verdict(page)) === "fail", "tiny custom shape fails");
  check((await page.locator(".cause").innerText()).includes("Square or Rounded"), "shape advice");
  await button(page, "Use rounded dots and square eyes").click();
  check((await verdict(page)) === "pass", "shape reset passes");

  for (const dot of ["Square", "Rounded", "Circle", "Diamond", "Custom"]) {
    await page.getByRole("group", { name: "Dot shape" }).getByRole("button", { name: dot, exact: true }).click();
    if (dot === "Custom") await page.locator("#custom-path").fill("M0.5 0 L1 0.5 L0.5 1 L0 0.5 Z");
    check((await verdict(page)) === "pass", `default content, dot ${dot}`);
  }
  await page.getByRole("group", { name: "Dot shape" }).getByRole("button", { name: "Rounded" }).click();
  for (const eye of ["Rounded", "Circle", "Diamond", "Square"]) {
    await page.getByRole("group", { name: "Eye shape (corners)" }).getByRole("button", { name: eye, exact: true }).click();
    check((await verdict(page)) === "pass", `default content, eye ${eye}`);
    if (SHOTS_DIR) await page.locator(".svg-canvas").screenshot({ path: join(SHOTS_DIR, `eye-${eye}.png`) });
  }

  await page.locator("#qr-data").fill("https://example.com");
  for (const [group, options] of [["Eye shape (corners)", ["Rounded", "Circle", "Diamond", "Square"]], ["Dot shape", ["Square", "Circle", "Diamond", "Rounded"]]]) {
    for (const option of options) {
      await page.getByRole("group", { name: group }).getByRole("button", { name: option, exact: true }).click();
      check((await verdict(page)) === "pass", `example.com at H, ${group} ${option}`);
    }
  }
  await page.getByRole("group", { name: "Eye shape (corners)" }).getByRole("button", { name: "Rounded" }).click();
  check((await verdict(page)) === "pass", "example.com at H, rounded dots and eyes");
  await page.getByRole("group", { name: "Eye shape (corners)" }).getByRole("button", { name: "Square" }).click();

  const url = page.url();
  await page.locator("#size").press("Enter");
  await button(page, "Help: Margin").press("Enter");
  check(page.url() === url && (await page.locator("#size").inputValue()) === "1024", "Enter does not submit");
  await page.keyboard.press("Escape");

  await page.locator("#logo-upload").setInputFiles(file);
  await page.locator(".upload-thumb").waitFor();
  check((await page.getByLabel("Replace logo", { exact: true }).count()) >= 1, "upload keeps a name");
  check((await page.locator(".upload-name").innerText()) === "sample.png", "upload shows the file name");
  check((await page.locator("#logo-size").getAttribute("aria-valuetext")) === "20%", "slider value text");
  await button(page, "Remove logo").focus();
  await page.keyboard.press("Enter");
  check(await page.evaluate(() => document.activeElement.id === "logo-upload"), "focus after Remove logo");

  await variant(page, "Pixel Art");
  await button(page, "Choose image").focus();
  const chooser = page.waitForEvent("filechooser");
  await page.waitForTimeout(300); // interception is enabled asynchronously
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(file);
  await page.waitForTimeout(500);
  check(await page.evaluate(() => document.activeElement.id === "art-image-upload"), "focus after Choose image");
  await expandAll(page);
  await button(page, "Remove image").focus();
  await page.keyboard.press("Enter");
  check(await page.evaluate(() => document.activeElement.id === "art-image-upload"), "focus after Remove image");

  await variant(page, "Doodle");
  await button(page, "Cancel").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  check(await page.evaluate(() => document.activeElement.textContent.includes("Shuffle")), "focus after Cancel");
  await page.keyboard.press("Enter");
  await button(page, "Cancel").focus();
  await button(page, "Cancel").waitFor({ state: "detached", timeout: 120000 });
  await page.waitForTimeout(200);
  check(await page.evaluate(() => document.activeElement !== document.body), "focus after drawing finishes");
  if (SHOTS_DIR) await page.screenshot({ path: join(SHOTS_DIR, "doodle.png") });
  await page.context().close();
}

// The dock appears once the proof has scrolled away and never covers the focused field.
for (const [width, height] of [[390, 844], [320, 700]]) {
  const page = await open({ width, height });
  await expandAll(page);
  check(!(await page.locator(".dock.visible").count()), `${width}: no dock while the proof is on screen`);
  await page.locator("#margin").evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.locator(".dock.visible").waitFor({ timeout: 3000 });
  for (const selector of ["#margin", "#size", "#gradient-end", "#foreground", "#logo-upload"]) {
    const field = page.locator(selector);
    if (!(await field.count())) continue;
    await field.focus();
    await page.waitForTimeout(250);
    const covered = await page.evaluate(() => {
      const dock = document.querySelector(".dock.visible");
      const target = document.activeElement.closest(".upload") ?? document.activeElement;
      return dock ? target.getBoundingClientRect().bottom - dock.getBoundingClientRect().top : 0;
    });
    check(covered <= 1, `${width} ${selector}: dock covers focus by ${covered}`);
  }
  await page.locator("#margin").focus();
  await button(page, "Help: Margin").click();
  await page.waitForTimeout(150);
  if (SHOTS_DIR) await page.screenshot({ path: join(SHOTS_DIR, `sheet-${width}.png`) });
  await page.keyboard.press("Escape");
  await button(page, "View preview").click();
  await page.waitForTimeout(400);
  check(!(await page.locator(".dock.visible").count()), `${width}: View preview returns to the proof`);
  await page.context().close();
}

// Downloads may only ever contain what the form currently says.
{
  const page = await open();
  await expandAll(page);
  const files = [];
  page.on("download", async (download) => {
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    files.push({ name: download.suggestedFilename(), body: Buffer.concat(chunks) });
  });
  const before = await page.locator(".svg-canvas").innerHTML();
  const clickBoth = () =>
    page.evaluate(() => {
      for (const node of document.querySelectorAll(".download-actions button, .dock button[aria-label^='Download']")) node.click();
    });
  const stale = async (label, change) => {
    await verdict(page);
    const seen = files.length;
    await change();
    await clickBoth();
    await page.waitForTimeout(120);
    check(files.length === seen, `stale download after ${label}: ${files.slice(seen).map((entry) => entry.name)}`);
  };

  await stale("content edit", () => page.locator("#qr-data").fill("https://example.org/codex"));
  await verdict(page);
  await button(page, "Download SVG").click();
  await page.waitForTimeout(300);
  check(files.at(-1)?.name === "qr-classic-example.org.svg", "file named for the new content");
  check(!files.at(-1)?.body.toString().includes(before.slice(-400)), "file holds the new artwork");

  // Style-only changes skip the content debounce. The clicks follow the change after a single microtask, which is
  // sooner than any real second input event but late enough for React to have applied the first.
  const staleInstant = async (label, selector) => {
    await verdict(page);
    const count = files.length;
    await page.evaluate(async (target) => {
      document.querySelector(target).click();
      await Promise.resolve();
      for (const node of document.querySelectorAll(".download-actions button")) node.click();
    }, selector);
    await page.waitForTimeout(150);
    check(files.length === count, `stale download after ${label}`);
  };
  await staleInstant("dot shape change", '[data-section="style"] .tiles.five button:nth-child(3)');
  await staleInstant("colour change", ".presets button:nth-child(3)");
  await stale("margin change", () => page.locator("#margin").fill("6"));
  await stale("size change", () => page.locator("#size").fill("512"));

  // Editing while the PNG is still rasterising must discard it.
  await verdict(page);
  const seen = files.length;
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...rest) {
      setTimeout(() => original.call(this, callback, ...rest), 900);
    };
  });
  await button(page, "Download PNG").click();
  await page.locator("#qr-data").fill("https://example.org/during-png");
  await page.waitForTimeout(1600);
  check(files.length === seen, "PNG of the old design saved after an edit");
  check((await page.locator(".export-note").innerText()).startsWith("The design changed"), "explains the discarded PNG");

  await variant(page, "Pixel Art");
  await page.locator("#art-image-upload").setInputFiles(file);
  await verdict(page);
  await stale("image replacement", () => page.locator("#art-image-upload").setInputFiles({ ...file, name: "other.png" }));

  await variant(page, "Classic");
  await verdict(page);
  const held = files.length;
  await page.locator("#logo-upload").setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("nope") });
  await page.locator(".inline-error").waitFor();
  check((await page.locator(".inline-error").innerText()).includes("could not be read"), "corrupt upload explained");
  await page.getByLabel("Foreground hex colour").fill("#oops");
  await page.getByLabel("Foreground hex colour").blur();
  await clickBoth();
  await page.waitForTimeout(300);
  check(files.length === held, "download with a rejected colour draft");
  check((await page.locator("#export-reason").innerText()).includes("colour"), "rejected colour reason");
  await page.context().close();
}

// A normal PNG arrives with the name and the pixel size shown on the page, with and without a poster.
for (const template of ["None", "Portrait"]) {
  const page = await open();
  await frame(page, template);
  await verdict(page);
  const shown = (await page.locator(".proof-meta").innerText()).match(/(\d+)×(\d+) px/);
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Download PNG").click()]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const name = `qr-classic${template === "None" ? "" : "-poster"}-glassgallery.my.id.png`;
  check(download.suggestedFilename() === name, `PNG name ${download.suggestedFilename()}`);
  check(
    body.readUInt32BE(16) === Number(shown[1]) && body.readUInt32BE(20) === Number(shown[2]),
    `PNG ${body.readUInt32BE(16)}×${body.readUInt32BE(20)} differs from ${shown[0]}`,
  );
  await page.context().close();
}

// On a phone the dock is where downloads and upload problems are seen.
{
  const page = await open({ width: 390, height: 844 });
  await expandAll(page);
  await page.locator("#margin").evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.locator(".dock.visible").waitFor();
  await Promise.all([page.waitForEvent("download"), button(page, "Download SVG now").click()]);
  check((await page.locator(".dock p").innerText()).startsWith("SVG downloaded"), "dock confirms the download");

  await page.locator("#logo-upload").setInputFiles({
    name: "viewbox.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>'),
  });
  await page.locator(".upload-name").waitFor({ timeout: 5000 });
  check((await page.locator(".upload-name").innerText()) === "viewbox.svg", "viewBox-only SVG logo accepted");

  await variant(page, "Pixel Art");
  await page.locator("#art-image-upload").setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("nope") });
  await page.locator(".empty-state .inline-error").waitFor({ timeout: 5000 });
  check(true, "upload error shown on the stage");
  await page.context().close();
}

// The proof mat keeps its size in every state, and nothing inside the sticky panel scrolls.
for (const [width, height] of [[1440, 900], [1280, 720], [390, 844], [320, 700]]) {
  const page = await open({ width, height });
  await expandAll(page);
  const mat = () => page.locator(".preview").evaluate((node) => Math.round(node.getBoundingClientRect().height));
  const idle = await mat();
  const fits = async (label) => {
    const result = await page.evaluate(() => {
      const panel = document.querySelector(".preview-panel");
      return { inner: panel.scrollHeight - panel.clientHeight, page: document.documentElement.scrollWidth - innerWidth };
    });
    check(result.inner <= 1 && result.page <= 0, `${width} ${label}: panel scroll ${result.inner}, overflow ${result.page}`);
    if (width > 980) {
      const bottom = await button(page, "Download SVG").evaluate((node) => node.getBoundingClientRect().bottom);
      check(bottom <= height, `${width} ${label}: download below the fold at ${Math.round(bottom)}`);
    }
  };
  await fits("idle");
  await page.locator("#qr-data").fill("");
  await page.locator(".error-state").waitFor();
  check((await mat()) === idle, `${width}: mat height changes on error`);
  await page.locator("#qr-data").fill("https://example.com");
  await frame(page, "Portrait");
  await verdict(page);
  check((await mat()) === idle, `${width}: mat height changes with a poster`);
  await page.evaluate(() => scrollTo(0, 0));
  await fits("poster");
  await frame(page, "None");
  await variant(page, "Pixel Art");
  await page.locator(".empty-state").waitFor();
  check((await mat()) === idle, `${width}: mat height changes when empty`);
  await variant(page, "Doodle");
  await page.locator(".drawing-status").waitFor();
  const busy = await mat();
  await button(page, "Cancel").click();
  await page.waitForTimeout(200);
  check((await mat()) === busy, `${width}: mat height changes after Cancel`);
  check((await page.locator(".preview .error-state:not(.neutral)").count()) === 0, `${width}: cancel is not styled as a failure`);
  await page.context().close();
}

// Scripts without metrics keep their natural spacing and stay on the page.
{
  const page = await open();
  for (const template of ["Portrait", "Landscape", "Badge"]) {
    await frame(page, template);
    await page.locator("#poster-title").fill("Привет, мир");
    await page.locator("#poster-subtitle").fill("It’s here – scan… Γειά σου");
    await page.locator("#poster-footer").fill("امسح الرمز لقراءة التفاصيل");
    await verdict(page);
    const outside = await page.locator(".svg-canvas > svg").evaluate((svg) =>
      [...svg.querySelectorAll(":scope > text")].filter((node) => {
        const box = node.getBBox();
        return box.x < -1 || box.x + box.width > svg.viewBox.baseVal.width + 1;
      }).length,
    );
    check(outside === 0, `${template}: non-Latin text outside the page`);
    if (SHOTS_DIR) await page.locator(".svg-canvas").screenshot({ path: join(SHOTS_DIR, `intl-${template}.png`) });
  }
  await page.context().close();
}

// Every rendered poster line stays on the page, including with a much wider substitute font.
{
  const page = await open();
  const copies = [
    ["W".repeat(40), "W".repeat(80), "W".repeat(48)],
    ["Eight wide words about this print issue", "Eight wide words about the international print edition and event details", "Point your camera at the code to read the detail"],
    ["Internationalisation", "漢字のテキスト".repeat(11), "📣 Scan 📣"],
  ];
  for (const template of ["Portrait", "Landscape", "Badge"]) {
    await frame(page, template);
    for (const [title, subtitle, footer] of copies) {
      await page.locator("#poster-title").fill(title);
      await page.locator("#poster-subtitle").fill(subtitle);
      await page.locator("#poster-footer").fill(footer);
      await page.waitForTimeout(200);
      for (const font of ["", "DejaVu Sans, monospace"]) {
        const outside = await page.locator(".svg-canvas > svg").evaluate((svg, family) => {
          const { width, height } = svg.viewBox.baseVal;
          return [...svg.querySelectorAll(":scope > text")]
            .map((node) => {
              if (family) node.setAttribute("font-family", family);
              const box = node.getBBox();
              return box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1 ? null : node.textContent;
            })
            .filter(Boolean);
        }, font);
        check(outside.length === 0, `${template} ${title.slice(0, 10)} ${font}: outside ${outside}`);
      }
    }
    await verdict(page);
    if (SHOTS_DIR) await page.locator(".svg-canvas").screenshot({ path: join(SHOTS_DIR, `poster-${template}.png`) });
  }
  await page.context().close();
}

{
  const page = await open({ width: 1440, height: 900 }, { forcedColors: "active" });
  await expandAll(page);
  const audit = async (label) => {
    const groups = await page.evaluate(() =>
      [...document.querySelectorAll("[aria-pressed='true']")].map((node) => {
        const other = node.parentElement.querySelector("[aria-pressed='false']");
        return {
          name: node.textContent.trim(),
          selected: getComputedStyle(node).borderTopWidth,
          other: other ? getComputedStyle(other).borderTopWidth : null,
        };
      }),
    );
    check(groups.length > 0, `${label}: has selections`);
    for (const group of groups) check(group.selected !== group.other, `${label}: forced colours selection for ${group.name}`);
  };
  await audit("classic");
  await frame(page, "Portrait");
  await audit("poster");
  await variant(page, "Fluid");
  await audit("fluid");
  await variant(page, "Pixel Art");
  await audit("pixel");
  await variant(page, "Doodle");
  await audit("doodle");
  await variant(page, "Classic");
  await button(page, "Help: Centre logo").click();
  await page.waitForTimeout(100);
  if (SHOTS_DIR) await page.screenshot({ path: join(SHOTS_DIR, "forced.png") });
  await page.context().close();
}

await browser.close();
console.log(JSON.stringify(counts));
console.log(`${checks - failures.length}/${checks} checks passed`);
for (const failure of failures) console.log("FAIL", failure);
for (const error of [...new Set(errors)]) console.log("CONSOLE", error);
process.exitCode = failures.length ? 1 : 0;
