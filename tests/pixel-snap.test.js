// The ground is drawn on whole pixels, and obstacles move in step with it.
import { describe, expect, it } from "bun:test";
import { DinoGame, drawScene, GROUND_Y, LEVELS, theme } from "../public/engine.js";

// Canvas stub that records the rects drawn with their color.
function draw(game) {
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
  drawScene(ctx, game);
  return rects;
}

function runningGame(level = 0) {
  const game = new DinoGame({ rng: () => 0.37 });
  game.start();
  game.invincible = true;
  game.level = game.levelVisual = level;
  return game;
}

describe("pixel snapping", () => {
  it.each(LEVELS.map((l, i) => [l.name, i]))("keeps %s's ground on whole pixels", (_, level) => {
    const game = runningGame(level);
    game.distance = 1234.567;
    // Embers drift down here too, but at fractional heights; the ground never does.
    const ground = draw(game).filter((r) => r.y >= GROUND_Y + 4 && Number.isInteger(r.y));
    expect(ground.length).toBeGreaterThan(50);
    expect(ground.filter((r) => !Number.isInteger(r.x))).toEqual([]);
  });

  it("keeps stars on whole pixels", () => {
    const game = runningGame();
    game.nightTransition = 1;
    const stars = draw(game).filter((r) => /^rgba\(255,255,255/.test(r.color));
    expect(stars.length).toBe(game.stars.length);
    for (const s of stars) expect([s.x % 1, s.y % 1]).toEqual([0, 0]);
  });

  it("moves obstacles in lockstep with the ground", () => {
    const game = runningGame();
    game.bumps = [{ x: 700, w: 7, o: 1 }];
    game.spawnObstacle();
    const { pebble, cactus } = theme(0);
    const gaps = new Set();
    for (let i = 0; i < 60; i++) {
      game.update(1 / 144);
      const rects = draw(game);
      gaps.add(rects.find((r) => r.color === cactus).x - rects.find((r) => r.color === pebble).x);
    }
    expect(gaps.size).toBe(1);
  });
});
