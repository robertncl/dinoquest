// Pterodactyls cast a ground shadow that shows how high they are flying.
import { describe, expect, it } from "bun:test";
import { DinoGame, drawScene, GROUND_Y, VIEW_W } from "../public/engine.js";

// Ground shadows drawn right of the dino, for a bird whose feet are `height` up.
function birdShadows(height) {
  const rects = [];
  const gradient = { addColorStop() {} };
  const ctx = {
    fillStyle: "",
    globalAlpha: 1,
    fillRect: (x, y, w, h) => rects.push({ x, y, w, h, color: ctx.fillStyle }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  for (const m of ["beginPath", "moveTo", "lineTo", "closePath", "arc", "clip", "save", "restore", "fill"]) {
    ctx[m] = () => {};
  }
  const game = new DinoGame({ rng: () => 0.5 });
  game.start();
  game.obstacles = [{ type: "bird", x: 500, y: GROUND_Y - 30 - height, w: 60, h: 30, flap: 0 }];
  drawScene(ctx, game);
  return rects
    .filter((r) => String(r.color).startsWith("rgba(0,0,0") && r.x > 300 && r.w < VIEW_W)
    .map((r) => ({ ...r, alpha: Number(r.color.match(/([\d.]+)\)$/)[1]) }));
}

describe("bird shadow", () => {
  it("sits on the ground under the bird, fainter and smaller the higher it flies", () => {
    const [low, mid, high] = [0, 30, 65].map((height) => {
      const shadows = birdShadows(height);
      expect(shadows.length).toBe(1);
      return shadows[0];
    });
    for (const s of [low, mid, high]) {
      expect(s.y).toBe(GROUND_Y + 3);
      expect(Math.abs(s.x + s.w / 2 - 530)).toBeLessThanOrEqual(1);
    }
    expect(low.w).toBeGreaterThan(mid.w);
    expect(mid.w).toBeGreaterThan(high.w);
    expect(low.alpha).toBeGreaterThan(mid.alpha);
    expect(mid.alpha).toBeGreaterThan(high.alpha);
  });
});
