// The stored high score is untrusted input: anything odd must read as "none".
import { describe, expect, it } from "bun:test";
import { DinoGame } from "../public/engine.js";

const load = (value) => new DinoGame({ storage: { getItem: () => value, setItem() {} } }).hiScore;

describe("stored high score", () => {
  it("accepts ordinary scores and floors fractions", () => {
    expect(load("1234")).toBe(1234);
    expect(load("99.9")).toBe(99);
  });

  it.each(["Infinity", "-Infinity", "NaN", "-50", "1e300", "", "abc", "[]", null])(
    "rejects %p",
    (value) => expect(load(value)).toBe(0)
  );

  it("works without any storage", () => {
    const game = new DinoGame({ storage: null });
    game.start();
    game.score = 42;
    expect(game.gameOver().hiScore).toBe(42);
  });
});
