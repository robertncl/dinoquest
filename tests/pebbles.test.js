// Ground pebbles must scroll fully off-screen before wrapping around.
import { describe, expect, it } from "bun:test";
import { DinoGame, drawScene, theme, VIEW_W } from "../public/engine.js";

// Canvas stub that records the rects drawn with their color and alpha.
function recorder() {
  const rects = [];
  const fills = [];
  const gradient = { addColorStop() {} };
  const ctx = {
    fillStyle: "",
    globalAlpha: 1,
    fillRect: (x, y, w, h) => rects.push({ x, y, w, h, color: ctx.fillStyle }),
    fill: () => fills.push(ctx.fillStyle),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  for (const m of ["beginPath", "moveTo", "lineTo", "closePath", "arc", "clip", "save", "restore"]) {
    ctx[m] = () => {};
  }
  return { ctx, rects, fills };
}

describe("ground pebbles", () => {
  it("never appear or vanish while partly visible", () => {
    const game = new DinoGame({ rng: () => 0.5 });
    game.bumps = [{ x: 5, w: 7, o: 1 }];
    const pebble = theme(0).pebble;
    let prev = null;
    for (let distance = 0; distance < 2 * VIEW_W; distance++) {
      game.distance = distance;
      game.groundOffset = distance % VIEW_W;
      const { ctx, rects } = recorder();
      drawScene(ctx, game);
      const { x, w } = rects.find((r) => r.color === pebble);
      if (prev !== null && x > prev) {
        // It wrapped: it had left the screen, and re-enters from outside it.
        expect(prev + w).toBeLessThanOrEqual(1);
        expect(x).toBeGreaterThanOrEqual(VIEW_W - 1);
      }
      prev = x;
    }
  });
});
