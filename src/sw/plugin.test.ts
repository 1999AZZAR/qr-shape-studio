import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServiceWorker } from "./plugin";

const SHELL_FILES = [
  "index.html",
  "assets/index-abc.js",
  "assets/worker-abc.js",
  "assets/index-abc.css",
  "assets/plus-jakarta-sans-latin-800-abc.woff2",
  "manifest.json",
  "icon-maskable-192-v2.png",
];
const SKIPPED_FILES = ["404.html", "service-worker.js", "og-image.png", "fonts/OFL.txt"];
const TEMPLATE = 'const CACHE_NAME = "__CACHE_NAME__";\nconst PRECACHE = __PRECACHE__;';

describe("service worker precache manifest", () => {
  let dist = "";
  const precache = (source: string): string[] => JSON.parse(source.split("const PRECACHE = ")[1].replace(/;$/, ""));

  beforeAll(async () => {
    dist = await mkdtemp(join(tmpdir(), "qr-sw-"));
    for (const file of [...SHELL_FILES, ...SKIPPED_FILES]) {
      await mkdir(dirname(join(dist, file)), { recursive: true });
      await writeFile(join(dist, file), file);
    }
  });

  afterAll(() => rm(dist, { recursive: true, force: true }));

  it("lists the app shell as URL paths, with the page as /", async () => {
    const paths = precache(await buildServiceWorker(dist, TEMPLATE));
    const expected = SHELL_FILES.map((file) => (file === "index.html" ? "/" : `/${file}`));
    expect(paths.sort()).toEqual(expected.sort());
  });

  it("names the cache after the precached contents", async () => {
    const first = await buildServiceWorker(dist, TEMPLATE);
    expect(await buildServiceWorker(dist, TEMPLATE)).toBe(first);
    await writeFile(join(dist, "manifest.json"), "changed");
    const second = await buildServiceWorker(dist, TEMPLATE);
    expect(second.split("\n")[0]).not.toBe(first.split("\n")[0]);
  });

  it("fills every placeholder in the real template", async () => {
    const template = await readFile(new URL("./sw.js", import.meta.url), "utf8");
    expect(await buildServiceWorker(dist, template)).not.toMatch(/__(CACHE_NAME|PRECACHE)__/);
  });
});
