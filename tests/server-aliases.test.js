// One file has endless URL spellings. They must share a single cache entry, or a
// client could grow the server's memory without limit.
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { rm, symlink } from "node:fs/promises";
import { connect } from "node:net";

const ROOT = new URL("..", import.meta.url).pathname;
const LINK = `${ROOT}public/__link-test-${process.pid}.json`;
let proc;
let port;

beforeAll(async () => {
  proc = Bun.spawn([process.execPath, "server.ts"], {
    cwd: ROOT,
    env: { ...process.env, HOST: "", PORT: "0" },
    stdout: "pipe",
  });
  const { value } = await proc.stdout.getReader().read();
  port = Number(new TextDecoder().decode(value).match(/:(\d+)\s*$/)[1]);
});
afterAll(async () => {
  proc.kill();
  await rm(LINK, { force: true });
});

// Request raw paths over one socket: fetch() would normalise some of them.
function heads(paths) {
  return new Promise((resolve, reject) => {
    const replies = [];
    let buffer = "";
    const socket = connect(port, "127.0.0.1");
    const next = () =>
      replies.length === paths.length
        ? (socket.end(), resolve(replies))
        : socket.write(`HEAD ${paths[replies.length]} HTTP/1.1\r\nHost: localhost\r\n\r\n`);
    socket.on("connect", next).on("error", reject);
    socket.on("data", (chunk) => {
      buffer += chunk;
      if (!buffer.includes("\r\n\r\n")) return;
      replies.push(buffer);
      buffer = "";
      next();
    });
  });
}

const residentMb = async () =>
  Number((await Bun.file(`/proc/${proc.pid}/status`).text()).match(/RssAnon:\s+(\d+)/)[1]) / 1024;

describe("URL aliases", () => {
  it("still serve the file they name", async () => {
    const [plain, ...aliases] = await heads(["/engine.js", "//engine.js", "/%65ngine%2ejs"]);
    const etag = plain.match(/etag: (.+)\r/i)[1];
    for (const reply of aliases) {
      expect(reply).toStartWith("HTTP/1.1 200");
      expect(reply).toContain(etag);
      expect(reply).toContain("text/javascript");
    }
  });

  it.skipIf(process.platform !== "linux")("do not each take up memory", async () => {
    const spellings = Array.from({ length: 800 }, (_, i) => "/".repeat(i + 1) + "engine.js");
    await heads(spellings.slice(0, 50)); // warm up
    const before = await residentMb();
    const replies = await heads(spellings);
    expect(replies.every((r) => r.startsWith("HTTP/1.1 200"))).toBe(true);
    // A cache entry per spelling would hold on to about 60 MB here.
    expect((await residentMb()) - before).toBeLessThan(25);
  });
});

describe("symlinks", () => {
  it("are not followed out of public/", async () => {
    await symlink(`${ROOT}package.json`, LINK);
    const [reply] = await heads([`/${LINK.split("/").pop()}`]);
    expect(reply).toStartWith("HTTP/1.1 404");
  });
});
