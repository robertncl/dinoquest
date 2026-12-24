// The dino's ground shadow follows it through a jump.
import { describe, expect, it } from "bun:test";
import { DinoGame, drawDino, GROUND_Y, JUMP_APEX, theme } from "../public/engine.js";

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

function shadowAt(height) {
  const game = new DinoGame({ rng: () => 0.5 });
  game.start();
  game.dino.onGround = height === 0;
  game.dino.feetY = GROUND_Y - height;
  const { ctx, rects } = recorder();
  drawDino(ctx, game, theme(0));
  const s = rects.find((r) => r.color.startsWith("rgba(0,0,0"));
  return { ...s, alpha: Number(s.color.match(/([\d.]+)\)$/)[1]), center: s.x + s.w / 2 };
}

describe("dino shadow", () => {
  it("stays on the ground, shrinking and fading with height", () => {
    const [ground, mid, apex] = [0, JUMP_APEX / 2, JUMP_APEX].map(shadowAt);
    expect(ground.alpha).toBe(0.16);
    expect(mid.w).toBeLessThan(ground.w);
    expect(apex.w).toBeLessThan(mid.w);
    expect(apex.alpha).toBeLessThan(mid.alpha);
    expect(apex.w).toBeGreaterThan(0);
    for (const s of [mid, apex]) {
      expect(s.y).toBe(ground.y);
      expect(Math.abs(s.center - ground.center)).toBeLessThanOrEqual(1);
    }
  });
});
