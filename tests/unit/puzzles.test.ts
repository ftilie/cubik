import { describe, expect, it } from "vitest";
import { locate, mixedCells, track } from "@/features/scanner/recognize";
import { photo, pyramid } from "./synthetic";

// The same faces on every run, so a failure can be reproduced.
let seed = 11;
const random = (count: number) => Array.from({ length: count }, () => "URFDLB"[(seed = (seed * 16807) % 2147483647) % 6]).join("");

describe("other puzzles", () => {
  const place = (i: number) => ({ x: 10 + i * 8, y: 20 + i * 20, size: 250 + i * 11 });

  it("accepts 3x3 faces, wherever they are", () => {
    for (let i = 0; i < 12; i++) expect(locate(photo(random(9), place(i))).puzzle).toBe("3x3");
  });
  it.each([4, 5, 6])("never takes a cube with %i stickers per side for a 3x3", (n) => {
    for (let i = 0; i < 8; i++) expect(locate(photo(random(n * n), { ...place(i), n })).puzzle).not.toBe("3x3");
  });
  it("never takes a 2x2 for a 3x3", () => {
    for (let i = 0; i < 8; i++) expect(locate(photo(random(4), { ...place(i), n: 2 })).puzzle).not.toBe("3x3");
  });
  it("never takes a pyramid for a 3x3, and refuses a grid placed on one by hand", () => {
    for (let i = 0; i < 8; i++) {
      const image = pyramid(random(9));
      expect(locate(image).puzzle).not.toBe("3x3");
      expect(mixedCells(image, { x: 0.3, y: 0.35, size: 0.4 })).toBeGreaterThanOrEqual(3);
    }
  });
  it("has no complaint about a well placed grid", () => {
    for (let i = 0; i < 8; i++) {
      const { x, y, size } = place(i);
      expect(mixedCells(photo(random(9), { x, y, size }), { x: x / 480, y: y / 640, size: size / 480 })).toBe(0);
    }
  });
});

describe("track", () => {
  it("follows a cube held roughly in the guide", () => {
    for (let i = 0; i < 8; i++) {
      const [x, y, size] = [92 + i * 5, 150 + i * 6, 255 + i * 5];
      const image = photo(random(9), { x, y, size });
      const { crop, puzzle } = track(image, { x: 110 / 480, y: 170 / 640, size: 270 / 480 });
      expect(puzzle).toBe("3x3");
      expect(Math.abs(crop.x * 480 - x)).toBeLessThan(size / 15);
      expect(Math.abs(crop.y * 640 - y)).toBeLessThan(size / 15);
    }
  });
  it("sees nothing in an empty guide, and refuses a 4x4", () => {
    const near = { x: 110 / 480, y: 170 / 640, size: 270 / 480 };
    expect(track(photo("U".repeat(9), { x: -999 }), near).puzzle).toBe("unknown");
    expect(track(photo(random(16), { x: 60, y: 120, size: 360, n: 4 }), near).puzzle).toBe("larger");
  });
  it("is quick enough for video", () => {
    const image = photo("URFDLBURF");
    const start = performance.now();
    for (let i = 0; i < 10; i++) track(image, { x: 110 / 480, y: 170 / 640, size: 270 / 480 });
    expect((performance.now() - start) / 10).toBeLessThan(80);
  });
});
