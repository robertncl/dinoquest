import { realpath } from "node:fs/promises";
import { sep } from "node:path";

const PORT = Number(Bun.env.PORT ?? 3000);
// Loopback only by default: Bun would otherwise listen on every interface and
// expose the server to the whole network. Set HOST=0.0.0.0 to opt in.
const HOST = Bun.env.HOST || "127.0.0.1";
const PUBLIC_DIR = new URL("./public/", import.meta.url);
const PUBLIC_ROOT = (await realpath(Bun.fileURLToPath(PUBLIC_DIR))) + sep;

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

// Sent on every response. Everything the page loads is same-origin, so the CSP
// can be locked to 'self'.
const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy":
    "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "permissions-policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
};

function contentTypeFor(pathname: string): string | undefined {
  const dot = pathname.lastIndexOf(".");
  if (dot === -1) return undefined;
  return CONTENT_TYPES[pathname.slice(dot)];
}

function text(body: string, status: number, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: { ...SECURITY_HEADERS, "content-type": "text/plain; charset=utf-8", ...extra },
  });
}

type Asset = {
  mtime: number;
  size: number;
  etag: string;
  raw: Uint8Array<ArrayBuffer>;
  gzip: Uint8Array<ArrayBuffer>;
};

// Contents of public/ held in memory. Entries are rebuilt when the file changes
// on disk, so `bun run dev` always serves fresh files. Keyed by real path, never
// by URL: one file has endless URL spellings (`//a.js`, `/%61.js`), and a key per
// spelling would let a client grow this map until the server runs out of memory.
const assets = new Map<string, Asset>();

async function loadAsset(path: string, file: ReturnType<typeof Bun.file>): Promise<Asset> {
  const { mtimeMs: mtime, size } = await file.stat();
  const cached = assets.get(path);
  if (cached && cached.mtime === mtime && cached.size === size) return cached;
  const raw = new Uint8Array(await file.arrayBuffer());
  // Weak, because the gzip and identity bodies share one tag.
  const etag = `W/"${Bun.hash(raw).toString(16)}"`;
  const asset = { mtime, size, etag, raw, gzip: Bun.gzipSync(raw, { level: 9 }) };
  assets.set(path, asset);
  return asset;
}

function acceptsGzip(req: Request): boolean {
  return /\bgzip\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))/i.test(req.headers.get("accept-encoding") ?? "");
}

function isFresh(req: Request, etag: string): boolean {
  const seen = req.headers.get("if-none-match");
  if (!seen) return false;
  return seen.split(",").some((tag) => tag.trim() === "*" || tag.trim() === etag);
}

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  async fetch(req) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return text("Method Not Allowed", 405, { allow: "GET, HEAD" });
    }

    const url = new URL(req.url);
    const pathname = url.pathname === "/" ? "/index.html" : url.pathname;

    // Prevent path traversal: resolve and confirm it stays under public/. The
    // path stays percent-encoded here and is decoded once, by fileURLToPath.
    const fileUrl = new URL("." + pathname, PUBLIC_DIR);
    if (!fileUrl.href.startsWith(PUBLIC_DIR.href)) {
      return text("Forbidden", 403);
    }

    // Both calls throw on paths that name no file (missing, encoded "/", NUL
    // bytes, malformed escapes); treat those as missing rather than a 500.
    let path: string;
    try {
      path = await realpath(Bun.fileURLToPath(fileUrl));
    } catch {
      return text("Not Found", 404);
    }
    // Check again now that symlinks are resolved: one may point out of public/.
    const file = Bun.file(path);
    if (!path.startsWith(PUBLIC_ROOT) || !(await file.exists())) return text("Not Found", 404);

    const asset = await loadAsset(path, file);
    const headers: Record<string, string> = {
      ...SECURITY_HEADERS,
      etag: asset.etag,
      // Store, but revalidate every time: file names carry no version.
      "cache-control": "no-cache",
      vary: "accept-encoding",
    };
    if (isFresh(req, asset.etag)) return new Response(null, { status: 304, headers });

    const type = contentTypeFor(path);
    if (type) headers["content-type"] = type;
    const gzip = acceptsGzip(req) && asset.gzip.length < asset.raw.length;
    if (gzip) headers["content-encoding"] = "gzip";
    return new Response(gzip ? asset.gzip : asset.raw, { headers });
  },
  // Backstop: never fall through to Bun's development error page, which
  // exposes stack traces and source to the client.
  error(err) {
    console.error(err);
    return text("Internal Server Error", 500);
  },
});

console.log(`DinoQuest running at http://${HOST === "127.0.0.1" ? "localhost" : HOST}:${server.port}`);
