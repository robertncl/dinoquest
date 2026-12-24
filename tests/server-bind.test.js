// The server must stay on loopback unless HOST opts in to something wider.
import { afterEach, describe, expect, it } from "bun:test";
import { networkInterfaces } from "node:os";

let proc;
afterEach(() => proc?.kill());

// Start the server on a free port and return that port.
async function start(env = {}) {
  proc = Bun.spawn([process.execPath, "server.ts"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, HOST: "", PORT: "0", ...env },
    stdout: "pipe",
  });
  const { value } = await proc.stdout.getReader().read();
  return Number(new TextDecoder().decode(value).match(/:(\d+)\s*$/)[1]);
}

const lan = Object.values(networkInterfaces())
  .flat()
  .find((i) => i.family === "IPv4" && !i.internal)?.address;

describe("server binding", () => {
  it("serves loopback with the hardening headers", async () => {
    const res = await fetch(`http://127.0.0.1:${await start()}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(res.headers.get("permissions-policy")).toContain("camera=()");
  });

  it.skipIf(!lan)("refuses connections on the LAN address by default", async () => {
    const port = await start();
    await expect(fetch(`http://${lan}:${port}/`)).rejects.toThrow();
  });

  it.skipIf(!lan)("listens on the LAN address when HOST opts in", async () => {
    const port = await start({ HOST: "0.0.0.0" });
    expect((await fetch(`http://${lan}:${port}/`)).status).toBe(200);
  });
});
