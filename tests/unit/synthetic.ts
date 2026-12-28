import type { Pixels } from "@/features/scanner/recognize";

/** Realistic-ish sticker colours, deliberately different from the app's palette. */
export const PAINT: Record<string, [number, number, number]> = {
  U: [226, 228, 230], R: [172, 28, 40], F: [28, 140, 72], D: [222, 204, 48], L: [232, 98, 36], B: [24, 78, 168],
};

interface Options {
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  size?: number;
  /** Per-channel gain, to imitate warm or cool light. */
  light?: [number, number, number];
  noise?: number;
  gap?: number;
  /** Stickers per side. */
  n?: number;
}

/** Draws a photo of one cube face on a cluttered background, with shading and noise. */
export function photo(colors: string, options: Options = {}): Pixels {
  const { width = 480, height = 640, x = 110, y = 170, size = 270, light = [1, 1, 1], noise = 8, gap = 0.07, n = 3 } = options;
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cell = size / n;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let rgb = [150 + 40 * Math.sin(px / 31) + 20 * Math.sin(py / 7), 128 + 30 * Math.sin(px / 23), 104 + 25 * Math.cos(py / 41)];
      const u = (px - x) / cell, v = (py - y) / cell;
      if (u >= -0.05 && v >= -0.05 && u < n + 0.05 && v < n + 0.05) {
        const fu = u - Math.floor(u), fv = v - Math.floor(v);
        const inside = u >= 0 && v >= 0 && u < n && v < n && Math.min(fu, fv, 1 - fu, 1 - fv) > gap;
        rgb = inside ? PAINT[colors[Math.floor(v) * n + Math.floor(u)]] : [22, 22, 24];
      }
      const shade = 0.82 + (0.25 * (px + py)) / (width + height);
      const grain = (random() - 0.5) * 2 * noise;
      const at = (py * width + px) * 4;
      for (let c = 0; c < 3; c++) data[at + c] = rgb[c] * shade * light[c] + grain;
      data[at + 3] = 255;
    }
  }
  return { data, width, height };
}

/** One face of a pyramid puzzle: nine triangles, split by dark lines. */
export function pyramid(colors: string, noise = 8): Pixels {
  const image = photo("U".repeat(9), { x: -999, noise });
  const [size, left, top] = [320, 80, 150];
  const height = (size * Math.sqrt(3)) / 2;
  for (let py = 0; py < image.height; py++) {
    for (let px = 0; px < image.width; px++) {
      // Position measured along the triangle's three sides, each from 0 to 3.
      const a = ((py - top) / height) * 3;
      const across = ((px - left) / size) * 3;
      const b = across - (3 - a) / 2, c = a - b;
      if (a < 0 || a > 3 || b < 0 || c < 0) continue;
      const parts = [a, b, c].map((v) => v - Math.floor(v));
      const line = parts.some((v) => Math.min(v, 1 - v) < 0.06);
      const cell = (Math.floor(a) * 3 + Math.floor(b) * 2 + Math.floor(c)) % 9;
      const rgb = line ? [22, 22, 24] : PAINT[colors[cell]];
      for (let k = 0; k < 3; k++) image.data[(py * image.width + px) * 4 + k] = rgb[k];
    }
  }
  return image;
}
