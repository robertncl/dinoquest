// Sprites are drawn as merged horizontal runs; the pixels must not change.
import { describe, expect, it } from "bun:test";
import { BIRD_UP, CACTUS_LARGE, DINO_BODY, drawSprite, DinoGame } from "../public/engine.js";

const PALETTE = { "#": "base", "@": "light", ".": "dark" };

// Paint a sprite into a map of "x,y" -> color, one entry per logical pixel.
function paint(sprite, unit) {
  const pixels = new Map();
  let rects = 0;
  const ctx = {
    fillStyle: "",
    fillRect(x, y, w, h) {
      rects++;
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) pixels.set(`${px},${py}`, ctx.fillStyle);
      }
    },
  };
  drawSprite(ctx, sprite, 10.4, 5.7, unit, PALETTE);
  return { pixels, rects };
}

describe("drawSprite batching", () => {
  it.each([["dino", DINO_BODY], ["cactus", CACTUS_LARGE], ["bird", BIRD_UP]])(
    "covers exactly the %s's pixels with fewer rects",
    (_, sprite) => {
      const unit = 3;
      const expected = new Map();
      let filled = 0;
      sprite.forEach((row, r) =>
        [...row].forEach((ch, c) => {
          if (ch === " ") return;
          filled++;
          for (let i = 0; i < unit * unit; i++) {
            const x = Math.round(10.4 + c * unit) + (i % unit);
            const y = Math.round(5.7 + r * unit) + Math.floor(i / unit);
            expected.set(`${x},${y}`, PALETTE[ch]);
          }
        })
      );
      const { pixels, rects } = paint(sprite, unit);
      expect(Object.fromEntries(pixels)).toEqual(Object.fromEntries(expected));
      expect(rects).toBeLessThan(filled);
    }
  );
});

describe("day/night transition", () => {
  it("settles exactly on its target so the palette can be reused", () => {
    const game = new DinoGame({ rng: () => 0.99 });
    game.start();
    game.invincible = true;
    game.score = 750;
    for (let i = 0; i < 300; i++) game.update(1 / 60);
    expect(game.nightTransition).toBe(1);
  });
});
