import { createHash } from "node:crypto";
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDirectory = path.join(projectRoot, "dist");

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) return listFiles(absolutePath);
      return [absolutePath];
    }),
  );
  return files.flat();
}

const files = await listFiles(distDirectory);
const assets = files
  .map((file) => path.relative(distDirectory, file).split(path.sep).join("/"))
  .filter((file) => file !== "sw.js")
  .sort();
const version = createHash("sha256")
  .update(assets.join("\n"))
  .digest("hex")
  .slice(0, 12);

const optionalPattern = /(?:^|\/)(?:pdf|excel|word)[^/]*\.(?:js|mjs)$/;
const coreAssets = assets.filter((asset) => !optionalPattern.test(asset));
const optionalAssets = assets.filter((asset) => optionalPattern.test(asset));

const worker = `const SCOPE = self.registration.scope;
const PREFIX = "cerces:" + encodeURIComponent(SCOPE) + ":";
const CACHE_NAME = PREFIX + "${version}";
const CORE_ASSETS = ${JSON.stringify(coreAssets.map((asset) => `./${asset}`), null, 2)};
const OPTIONAL_ASSETS = ${JSON.stringify(optionalAssets.map((asset) => `./${asset}`), null, 2)};

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key === CACHE_NAME) continue;
      if (key.startsWith(PREFIX)) {
        await caches.delete(key);
      } else if (/^zhiye-shell-[0-9a-f]{12}$/.test(key)) {
        // Older builds shared a namespace across installations. Only remove
        // a legacy shell when its own index and every entry belong here.
        const legacy = await caches.open(key);
        const urls = (await legacy.keys()).map(request => request.url);
        if (urls.includes(SCOPE + "index.html") &&
            urls.every(url => url.startsWith(SCOPE) && !url.slice(SCOPE.length).includes("/index.html"))) {
          await caches.delete(key);
        }
      }
    }
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(OPTIONAL_ASSETS.map(asset => cache.add(asset)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (request.mode === "navigate") {
      try { return await fetch(request); }
      catch { return (await cache.match("./index.html")) || Response.error(); }
    }
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && OPTIONAL_ASSETS.some(path => new URL(path, SCOPE).href === request.url)) {
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  })());
});
`;

await writeFile(path.join(distDirectory, "sw.js"), worker, "utf8");
console.log(
  `Generated offline cache ${version}: ${coreAssets.length} core, ${optionalAssets.length} optional assets.`,
);
