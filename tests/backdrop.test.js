// Backdrop silhouettes must slide past as rigid shapes. Resampling them at
// screen-fixed columns makes their edges crawl and their features change width.
import { describe, expect, it } from "bun:test";
import { DinoGame, drawScene, LEVELS, VIEW_W } from "../public/engine.js";

// Draw one frame and return each silhouette as its top edge at every screen x.
function silhouettes(level, distance) {
  const paths = [];
  const gradient = { addColorStop() {} };
  const ctx = {
    globalAlpha: 1,
    beginPath: () => paths.push([]),
    lineTo: (x, y) => paths.at(-1).push([x, y]),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  for (const m of ["fillRect", "moveTo", "closePath", "arc", "clip", "save", "restore", "fill"]) {
    ctx[m] = () => {};
  }
  const game = new DinoGame({ rng: () => 0.5 });
  game.level = game.levelVisual = level;
  game.distance = distance;
  drawScene(ctx, game);

  return paths.filter((p) => p.length).map((points) => {
    const tops = Array(VIEW_W);
    // Points come in pairs: the left and right end of one column's top edge.
    for (let i = 0; i + 1 < points.length; i += 2) {
      const [[left, y], [right]] = [points[i], points[i + 1]];
      for (let x = Math.max(0, left); x < Math.min(VIEW_W, right); x++) tops[x] = y;
    }
    return tops;
  });
}

// Is `b` exactly `a` moved left by some whole number of pixels?
function slidRigidly(a, b) {
  for (let shift = 0; shift <= 10; shift++) {
    if (a.slice(shift).every((y, x) => b[x] === y)) return true;
  }
  return false;
}

describe("backdrop silhouettes", () => {
  it.each(LEVELS.map((l, i) => [l.name, i]))("slide rigidly in %s", (_, level) => {
    let prev = silhouettes(level, 4000);
    expect(prev.length).toBe(2);
    for (let distance = 4005.3; distance < 4200; distance += 5.3) {
      const next = silhouettes(level, distance);
      expect(next.map((tops, i) => slidRigidly(prev[i], tops))).toEqual([true, true]);
      prev = next;
    }
  });

  it("cover the full width of the view", () => {
    for (let level = 0; level < LEVELS.length; level++) {
      for (const tops of silhouettes(level, 777.7)) {
        expect(tops.every(Number.isFinite)).toBe(true);
        expect(Object.keys(tops).length).toBe(VIEW_W);
      }
    }
  });
});
