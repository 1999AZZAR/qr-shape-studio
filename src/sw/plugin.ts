import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const TEMPLATE_PATH = fileURLToPath(new URL("./sw.js", import.meta.url));

// Not part of the offline app shell: the error page, social image, licence text and the worker itself.
const EXCLUDED = new Set(["404.html", "service-worker.js", "og-image.png", "fonts/OFL.txt"]);

export async function buildServiceWorker(distDir: string, template: string): Promise<string> {
  const entries = await readdir(distDir, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(distDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((file) => !EXCLUDED.has(file))
    .sort();

  if (!files.includes("index.html")) {
    throw new Error("Service worker build: index.html is missing from the output");
  }

  const hash = createHash("sha256").update(template);
  for (const file of files) {
    hash.update(file).update(await readFile(join(distDir, file)));
  }

  // nginx redirects /index.html to /, and a redirected response cannot answer a navigation.
  const paths = files.map((file) => (file === "index.html" ? "/" : `/${file}`));

  return template
    .replace("__CACHE_NAME__", `qr-studio-${hash.digest("hex").slice(0, 16)}`)
    .replace("__PRECACHE__", () => JSON.stringify(paths));
}

export function serviceWorker(): Plugin {
  let outDir = "";
  let failed = false;
  return {
    name: "qr-studio-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    buildEnd(error) {
      failed = Boolean(error);
    },
    async closeBundle() {
      if (failed) {
        return;
      }
      const template = await readFile(TEMPLATE_PATH, "utf8");
      await writeFile(join(outDir, "service-worker.js"), await buildServiceWorker(outDir, template));
    },
  };
}
