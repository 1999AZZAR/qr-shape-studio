// Browser accessibility checks. Needs an existing playwright-core and Chromium; installs nothing.
//   PLAYWRIGHT_CORE=/path/to/playwright-core CHROME_PATH=/path/to/chrome BASE_URL=http://127.0.0.1:4199/ node e2e/a11y.mjs
import { join } from "node:path";
import { pathToFileURL } from "node:url";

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
    await page.waitForTimeout(30);
    check((await openPanels(page)) === 0, `${tag}: Escape closes`);
    check((await trigger.getAttribute("aria-expanded")) === "false", `${tag}: expanded false`);
    check(await trigger.evaluate((node) => node === document.activeElement), `${tag}: focus on trigger after Escape`);

    if (interact) {
      await page.keyboard.press("Space");
      await page.waitForTimeout(30);
      check((await openPanels(page)) === 1, `${tag}: Space opens`);
      await panel.click();
      check((await openPanels(page)) === 1, `${tag}: click inside keeps open`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(30);
      check(await trigger.evaluate((node) => node === document.activeElement), `${tag}: Escape after inner click`);
      await page.keyboard.press("Space");
      await page.waitForTimeout(30);
      await page.keyboard.press("Tab");
      await page.waitForTimeout(30);
      check((await openPanels(page)) === 0, `${tag}: Tab away closes`);
      await trigger.click();
      await page.mouse.click(2, 2);
      await page.waitForTimeout(30);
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
  for (const name of ["Classic", "Fluid", "Pixel Art", "Halftone", "Doodle", "Icons"]) {
    await variant(page, name);
    if (name === "Classic") {
      await button(page, "Custom").click();
      await button(page, "Linear Gradient").click();
      await page.locator("#logo-upload").setInputFiles(file);
      await page.locator("#poster-enabled").check();
    }
    if (name === "Pixel Art") await page.locator("#art-image-upload").setInputFiles(file);
    if (name === "Doodle" || name === "Icons") {
      // Doodle generation is random and may legitimately give up; the help must work either way.
      await page.locator(".svg-canvas, .error-state:not(:has-text('Drawing'))").first().waitFor({ timeout: 120000 });
    }
    await page.waitForTimeout(600);
    counts[`${width} ${name}`] = await auditHelp(page, `${width} ${name}`, { interact: width === 1440 && name === "Classic" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `${width} ${name}: horizontal overflow ${overflow}`);
    if (name === "Classic") {
      await button(page, "Rounded").first().click();
      await button(page, "Solid Flat").click();
    }
  }
  if (SHOTS_DIR) await page.screenshot({ path: join(SHOTS_DIR, `full-${width}.png`), fullPage: true });
  await page.context().close();
}

{
  const page = await open();
  for (const group of ["Variant", "Error correction", "Dot shape", "Eye shape (corners)", "Fill style", "Export background", "Centre logo"]) {
    check((await page.getByRole("group", { name: group, exact: true }).count()) === 1, `group name ${group}`);
  }
  for (const field of ["Content", "Foreground", "Size", "Margin"]) {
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
  const svgButton = button(page, "Export SVG");
  const pngButton = button(page, "Export PNG");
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
  check((await page.locator(".export-note").innerText()) === "SVG downloaded.", "export note shown");
  await page.locator("#qr-data").fill("https://example.com/changed");
  await page.waitForTimeout(700);
  check((await page.locator(".export-note").innerText()) === "", "export note cleared after edit");

  for (const [id, bad, good] of [["size", "5", "1024"], ["margin", "40", "4"]]) {
    await page.locator(`#${id}`).fill(bad);
    await page.waitForTimeout(1300);
    check((await page.locator(`#${id}`).getAttribute("aria-invalid")) === "true", `${id}: aria-invalid`);
    check((await page.locator(".svg-canvas").count()) === 1, `${id}: preview kept`);
    check((await live(page).innerText()).toLowerCase().startsWith(id), `${id}: announced`);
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
  await button(page, "Reset colours").focus();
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
  check((await page.locator(".scan-badge.fail").innerText()).includes("Square or Rounded"), "shape advice");
  await button(page, "Reset colours and shapes").click();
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
  await button(page, "Help: Size").press("Enter");
  check(page.url() === url && (await page.locator("#size").inputValue()) === "1024", "Enter does not submit");
  await page.keyboard.press("Escape");

  await page.locator("#logo-upload").setInputFiles(file);
  check((await page.getByLabel("Upload logo", { exact: true }).count()) >= 1, "upload keeps its name");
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

{
  const page = await open({ width: 390, height: 844 });
  await page.locator("#margin").evaluate((node) => node.scrollIntoView({ block: "center" }));
  const bar = await page.locator(".mobile-status").boundingBox();
  check(bar && bar.y >= -0.5 && bar.y < 2, "mobile status bar sticks");
  await page.locator("#margin").focus();
  const focused = await page.locator("#margin").boundingBox();
  check(focused.y >= bar.y + bar.height, "status bar does not cover focus");
  await button(page, "Help: Margin").click();
  await page.waitForTimeout(100);
  if (SHOTS_DIR) await page.screenshot({ path: join(SHOTS_DIR, "sheet-390.png") });
  await page.context().close();
}

{
  const page = await open({ width: 1440, height: 900 }, { forcedColors: "active" });
  const borders = await page.evaluate(() =>
    ["true", "false"].map((state) => getComputedStyle(document.querySelector(`.shape-grid [aria-pressed="${state}"]`)).borderTopWidth),
  );
  check(borders[0] !== borders[1], `forced colours selection ${borders}`);
  await button(page, "Help: Dot shape").click();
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
