// Compression and revalidation behaviour of the static file server.
import { afterAll, beforeAll, describe, expect, it } from "bun:test";

const ROOT = new URL("..", import.meta.url).pathname;
const SCRATCH = `${ROOT}public/__cache-test-${process.pid}.js`;
let proc;
let base;

beforeAll(async () => {
  proc = Bun.spawn([process.execPath, "server.ts"], {
    cwd: ROOT,
    env: { ...process.env, PORT: "0" },
    stdout: "pipe",
  });
  const { value } = await proc.stdout.getReader().read();
  base = `http://localhost:${new TextDecoder().decode(value).match(/:(\d+)\s*$/)[1]}`;
});
afterAll(async () => {
  proc.kill();
  await Bun.file(SCRATCH).delete().catch(() => {});
});

const get = (path, headers = {}, init = {}) =>
  fetch(base + path, { headers, decompress: false, ...init });

describe("static file caching", () => {
  it("gzips for clients that accept it, with identical content", async () => {
    const res = await get("/engine.js", { "accept-encoding": "gzip" });
    expect(res.headers.get("content-encoding")).toBe("gzip");
    expect(res.headers.get("vary")).toBe("accept-encoding");
    const source = await Bun.file(`${ROOT}public/engine.js`).text();
    const body = new Uint8Array(await res.arrayBuffer());
    expect(body.length).toBeLessThan(source.length / 2);
    expect(new TextDecoder().decode(Bun.gunzipSync(body))).toBe(source);
  });

  it("sends identity bodies when gzip is absent or refused", async () => {
    for (const enc of ["identity", "gzip;q=0", "br, gzip; q=0.0"]) {
      const res = await get("/engine.js", { "accept-encoding": enc });
      expect(res.headers.get("content-encoding")).toBeNull();
      expect(await res.text()).toBe(await Bun.file(`${ROOT}public/engine.js`).text());
    }
  });

  it("answers a matching validator with an empty 304", async () => {
    const etag = (await get("/style.css")).headers.get("etag");
    const res = await get("/style.css", { "if-none-match": `"other", ${etag}` });
    expect(res.status).toBe(304);
    expect(await res.text()).toBe("");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect((await get("/style.css", { "if-none-match": '"stale"' })).status).toBe(200);
  });

  it("supports HEAD", async () => {
    const res = await get("/", {}, { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toBeTruthy();
    expect(await res.text()).toBe("");
  });

  it("picks up files edited while the server is running", async () => {
    const path = "/" + SCRATCH.split("/").pop();
    await Bun.write(SCRATCH, "export const a = 1;");
    const first = await get(path);
    await Bun.write(SCRATCH, "export const a = 22;");
    const second = await get(path);
    expect(await second.text()).toBe("export const a = 22;");
    expect(second.headers.get("etag")).not.toBe(first.headers.get("etag"));
  });
});
