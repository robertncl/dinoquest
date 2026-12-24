// Night-sky rendering: the moon's dark side and the star twinkle.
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

function nightGame() {
  const game = new DinoGame({ rng: () => 0.5 });
  game.nightTransition = 1;
  return game;
}

describe("night sky", () => {
  it("never paints the moon's dark side with an opaque sky-colored disc", () => {
    const { ctx, fills } = recorder();
    drawScene(ctx, nightGame());
    expect(fills).toContain("#eef0d8");
    expect(fills).not.toContain(theme(1, 0).skyTop);
  });

  it("twinkles smoothly across the ground-scroll wrap", () => {
    const starAlpha = (distance) => {
      const game = nightGame();
      game.distance = distance;
      game.groundOffset = distance % VIEW_W;
      const { ctx, rects } = recorder();
      drawScene(ctx, game);
      return Number(rects.find((r) => /^rgba\(255,255,255/.test(r.color)).color.match(/([\d.]+)\)$/)[1]);
    };
    expect(Math.abs(starAlpha(VIEW_W + 0.5) - starAlpha(VIEW_W - 0.5))).toBeLessThan(0.02);
  });
});
