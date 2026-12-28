import { rgbToLab, type Lab } from "./color";

/** The part of ImageData we need, so this runs without a browser. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** A square region, in fractions of the image width and height. `size` is relative to the width. */
export interface Crop {
  x: number;
  y: number;
  size: number;
}

/** What a photo appears to show. Only a 3x3 can be solved. */
export type Puzzle = "3x3" | "smaller" | "larger" | "unknown";

export interface Sighting {
  crop: Crop;
  puzzle: Puzzle;
}

/** Swap this out to plug in a different vision backend. */
export interface FaceRecognizer {
  /** Finds the cube anywhere in a photo. */
  locate(image: Pixels): Sighting;
  /** Finds the cube close to where it is expected. Fast enough for live video. */
  track(image: Pixels, near: Crop): Sighting;
  /** How many of the nine cells are not one plain colour. */
  mixedCells(image: Pixels, crop: Crop): number;
  sample(image: Pixels, crop: Crop): Lab[];
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

/** Median colour in the middle of each cell, which ignores glare spots and logos. */
export function sample({ data, width, height }: Pixels, crop: Crop): Lab[] {
  const cell = (crop.size * width) / 3;
  return Array.from({ length: 9 }, (_, i) => {
    const cx = crop.x * width + cell * ((i % 3) + 0.5);
    const cy = crop.y * height + cell * (Math.floor(i / 3) + 0.5);
    const channels: number[][] = [[], [], []];
    const steps = 9;
    for (let sy = 0; sy < steps; sy++) {
      for (let sx = 0; sx < steps; sx++) {
        const x = Math.round(cx + (sx / (steps - 1) - 0.5) * cell * 0.5);
        const y = Math.round(cy + (sy / (steps - 1) - 0.5) * cell * 0.5);
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const at = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) channels[c].push(data[at + c]);
      }
    }
    if (!channels[0].length) return [0, 0, 0];
    return rgbToLab(median(channels[0]), median(channels[1]), median(channels[2]));
  });
}

/** Small enough to try every position, then large enough to judge the gaps between stickers. */
const SEARCH_SIZE = 150;
const JUDGE_SIZE = 320;
/** Scores above this are a grid; plain surfaces and clutter stay well below. */
const CONFIDENT = 9;

interface Box {
  x: number;
  y: number;
  size: number;
}

/** A shrunken copy of the image that can report the mean and spread of any rectangle instantly. */
function survey(image: Pixels, longest = SEARCH_SIZE) {
  const scale = Math.max(1, Math.max(image.width, image.height) / longest);
  const w = Math.floor(image.width / scale);
  const h = Math.floor(image.height / scale);

  // Summed-area tables for each Lab channel and its square.
  const stride = w + 1;
  const sums = Array.from({ length: 6 }, () => new Float64Array(stride * (h + 1)));
  const block = Math.max(1, Math.floor(scale));
  const row = new Float64Array(6);
  for (let y = 0; y < h; y++) {
    row.fill(0);
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let by = 0; by < block; by++) {
        for (let bx = 0; bx < block; bx++) {
          const at = (Math.min(image.height - 1, Math.floor(y * scale) + by) * image.width + Math.min(image.width - 1, Math.floor(x * scale) + bx)) * 4;
          r += image.data[at]; g += image.data[at + 1]; b += image.data[at + 2]; n++;
        }
      }
      const lab = rgbToLab(r / n, g / n, b / n);
      const at = (y + 1) * stride + x + 1;
      for (let c = 0; c < 3; c++) {
        row[c] += lab[c];
        row[c + 3] += lab[c] ** 2;
        sums[c][at] = sums[c][at - stride] + row[c];
        sums[c + 3][at] = sums[c + 3][at - stride] + row[c + 3];
      }
    }
  }

  const clampX = (v: number) => Math.max(0, Math.min(w, Math.round(v)));
  const clampY = (v: number) => Math.max(0, Math.min(h, Math.round(v)));
  const mean = (channel: number, left: number, top: number, right: number, bottom: number) => {
    const x0 = Math.min(clampX(left), w - 1), y0 = Math.min(clampY(top), h - 1);
    const x1 = Math.max(clampX(right), x0 + 1), y1 = Math.max(clampY(bottom), y0 + 1);
    const t = sums[channel];
    return (t[y1 * stride + x1] - t[y0 * stride + x1] - t[y1 * stride + x0] + t[y0 * stride + x0]) / ((x1 - x0) * (y1 - y0));
  };

  /** Brightness and unevenness of the middle of one cell. */
  const cellAt = (x: number, y: number, cell: number) => {
    let spread = 0;
    const box = [x + 0.22 * cell, y + 0.22 * cell, x + 0.78 * cell, y + 0.78 * cell] as const;
    for (let c = 0; c < 3; c++) spread += Math.sqrt(Math.max(0, mean(c + 3, ...box) - mean(c, ...box) ** 2));
    return { light: mean(0, ...box), spread };
  };
  const thickness = (cell: number) => Math.max(1, cell * 0.05);
  const columnLight = (x: number, top: number, bottom: number, cell: number) => {
    const left = Math.max(0, Math.min(w - 1, Math.round(x - thickness(cell))));
    return mean(0, left, top, left + Math.max(1, Math.round(thickness(cell) * 2)), bottom);
  };
  const rowLight = (y: number, left: number, right: number, cell: number) => {
    const top = Math.max(0, Math.min(h - 1, Math.round(y - thickness(cell))));
    return mean(0, left, top, right, top + Math.max(1, Math.round(thickness(cell) * 2)));
  };

  /** How well an n by n grid fits: cells should be flat, and the lines between them darker. */
  const score = ({ x, y, size }: Box, n: number): number => {
    const cell = size / n;
    const cells = Array.from({ length: n * n }, (_, i) => cellAt(x + (i % n) * cell, y + Math.floor(i / n) * cell, cell));
    let spread = 0;
    for (const c of cells) spread += c.spread;
    // Compare each stretch of line with the stickers right beside it. Measured against the
    // whole face, a row of dark stickers would look like a gap.
    const lines: number[] = [];
    const inside: number[] = [];
    for (let i = 0; i <= n; i++) {
      let column = 0, row = 0;
      for (let j = 0; j < n; j++) {
        const before = Math.max(0, i - 1), after = Math.min(n - 1, i);
        const from = j * cell, to = from + cell;
        const c = Math.min(cells[j * n + before].light, cells[j * n + after].light) - columnLight(x + i * cell, y + from, y + to, cell);
        const l = Math.min(cells[before * n + j].light, cells[after * n + j].light) - rowLight(y + i * cell, x + from, x + to, cell);
        column += c;
        row += l;
        if (i > 0 && i < n) inside.push(c, l);
      }
      lines.push(column / n, row / n);
    }
    // Judge by the least convincing half. A grid at the wrong size, or one sticker over,
    // still has some good lines, but only the right grid has all of them.
    const weakest = lines.sort((a, b) => a - b).slice(0, n + 1);
    // Every sticker is separated from its neighbours. A strip of background counted as an
    // extra row is not, so the faintest quarter of the inner gaps must still be there.
    const faint = inside.sort((a, b) => a - b).slice(0, inside.length / 4);
    const missing = Math.max(0, 7 - faint.reduce((a, b) => a + b, 0) / faint.length) * 3;
    return Math.min(weakest.reduce((a, b) => a + b, 0) / weakest.length, 45) - spread / n ** 2 - missing;
  };

  const refine = (start: Box & { value: number }, n: number) => {
    let best = start;
    for (let radius = best.size / 30; radius > 0.4; radius /= 2) {
      const { x, y, size } = best;
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const ds of [-1, 0, 1]) {
        const box = { x: x + dx * radius, y: y + dy * radius, size: size + ds * radius };
        if (box.x < 0 || box.y < 0 || box.x + box.size > w || box.y + box.size > h) continue;
        const value = score(box, n);
        if (value > best.value) best = { ...box, value };
      }
    }
    return best;
  };

  /** Whether a 3x3 grid is only part of a bigger one, with more stickers just outside it. */
  const continues = ({ x, y, size, value }: Box & { value: number }): boolean => {
    const cell = size / 3;
    // The extra stickers must be about as clear as the rest, or they are just background.
    const enough = Math.max(CONFIDENT, value / 2);
    for (const dx of [0, cell]) for (const dy of [0, cell]) {
      const box = { x: x - dx, y: y - dy, size: size + cell };
      if (box.x < 0 || box.y < 0 || box.x + box.size > w || box.y + box.size > h) continue;
      if (refine({ ...box, value: score(box, 4) }, 4).value > enough) return true;
    }
    // A bigger cube may run off the photo, so a single extra row or column counts too.
    return [[-1, 0], [3, 0], [0, -1], [0, 3]].some(([column, line]) => {
      const vertical = line === 0;
      const left = x + column * cell, top = y + line * cell;
      const right = left + (vertical ? cell : size), bottom = top + (vertical ? size : cell);
      // Allow the row to run slightly off the photo, but it must mostly be there.
      if (left < -cell * 0.12 || top < -cell * 0.12 || right > w + cell * 0.12 || bottom > h + cell * 0.12) return false;
      const cells = [0, 1, 2].map((i) => cellAt(vertical ? left : left + i * cell, vertical ? top + i * cell : top, cell));
      if (cells.some((c) => c.spread > 20)) return false;
      const gaps = [1, 2].map((i) => Math.min(cells[i - 1].light, cells[i].light) - (vertical ? rowLight(top + i * cell, left, right, cell) : columnLight(left + i * cell, top, bottom, cell)));
      const far = vertical ? columnLight(column < 0 ? left : right, top, bottom, cell) : rowLight(line < 0 ? top : bottom, left, right, cell);
      gaps.push(cells.reduce((sum, c) => sum + c.light, 0) / 3 - far);
      return Math.min(...gaps) > 3 && gaps[0] + gaps[1] + gaps[2] > 3 * enough;
    });
  };

  const toCrop = (box: Box): Crop => ({ x: box.x / w, y: box.y / h, size: box.size / w });
  const toBox = (crop: Crop): Box => ({ x: crop.x * w, y: crop.y * h, size: crop.size * w });
  return { w, h, score, refine, continues, cellAt, toCrop, toBox };
}

type Survey = ReturnType<typeof survey>;

function search({ w, h, score, refine }: Survey, n: number) {
  const min = Math.min(w, h);
  let best = { x: (w - min * 0.7) / 2, y: (h - min * 0.7) / 2, size: min * 0.7, value: -Infinity };
  for (let size = min * 0.3; size <= min; size *= 1.05) {
    const step = Math.max(1, size / (n * 10));
    for (let y = 0; y + size <= h; y += step) {
      for (let x = 0; x + size <= w; x += step) {
        const value = score({ x, y, size }, n);
        if (value > best.value) best = { x, y, size, value };
      }
    }
  }
  return refine(best, n);
}

export function locate(image: Pixels): Sighting {
  const coarse = survey(image), fine = survey(image, JUDGE_SIZE);
  const best = (n: number) => {
    const box = fine.toBox(coarse.toCrop(search(coarse, n)));
    // The small copy can be one sticker off, where dark stickers blur into the background.
    const cell = box.size / n;
    const near = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ ...box, x: box.x + dx * cell, y: box.y + dy * cell })))
      .filter((b) => b.x > -cell / 4 && b.y > -cell / 4 && b.x + b.size < fine.w + cell / 4 && b.y + b.size < fine.h + cell / 4)
      .map((b) => ({ ...b, x: Math.max(0, Math.min(b.x, fine.w - b.size)), y: Math.max(0, Math.min(b.y, fine.h - b.size)) }));
    return near.map((b) => fine.refine({ ...b, value: fine.score(b, n) }, n)).reduce((a, b) => (b.value > a.value ? b : a));
  };
  const two = best(2);
  // A 2x2 grid may also be sitting on part of a 3x3, so see whether the rest is there.
  const grown = [0, 1].flatMap((dx) => [0, 1].map((dy) => {
    const cell = two.size / 2;
    const box = { x: two.x - dx * cell, y: two.y - dy * cell, size: cell * 3 };
    const inside = box.x >= 0 && box.y >= 0 && box.x + box.size <= fine.w && box.y + box.size <= fine.h;
    return inside ? fine.refine({ ...box, value: fine.score(box, 3) }, 3) : { ...box, value: -Infinity };
  }));
  const three = [best(3), ...grown].reduce((a, b) => (b.value > a.value ? b : a));
  // Stickers of a 2x2, cut in half, can pass for a small 3x3. The bigger grid is the real one.
  const isThree = three.value > CONFIDENT && !(two.value > CONFIDENT && two.size / 2 > (three.size / 3) * 1.25);
  if (isThree) return { crop: fine.toCrop(three), puzzle: fine.continues(three) ? "larger" : "3x3" };
  const size = Math.min(fine.w, fine.h) * 0.7;
  const crop = fine.toCrop({ x: (fine.w - size) / 2, y: (fine.h - size) / 2, size });
  return { crop, puzzle: two.value > CONFIDENT ? "smaller" : "unknown" };
}

export function track(image: Pixels, near: Crop): Sighting {
  const view = survey(image);
  const { x, y, size } = view.toBox(near);
  let best = { x, y, size, value: -Infinity };
  for (const grow of [0.72, 0.79, 0.86, 0.93, 1, 1.07, 1.14]) {
    const s = size * grow, reach = size * 0.16, step = size / 30;
    const cx = x + (size - s) / 2, cy = y + (size - s) / 2;
    for (let dy = -reach; dy <= reach; dy += step) {
      for (let dx = -reach; dx <= reach; dx += step) {
        const box = { x: cx + dx, y: cy + dy, size: s };
        if (box.x < 0 || box.y < 0 || box.x + s > view.w || box.y + s > view.h) continue;
        const value = view.score(box, 3);
        if (value > best.value) best = { ...box, value };
      }
    }
  }
  best = view.refine(best, 3);
  if (best.value <= CONFIDENT) return { crop: near, puzzle: "unknown" };
  return { crop: view.toCrop(best), puzzle: view.continues(best) ? "larger" : "3x3" };
}

export function mixedCells(image: Pixels, crop: Crop): number {
  const view = survey(image);
  const { x, y, size } = view.toBox(crop);
  const cell = size / 3;
  return Array.from({ length: 9 }, (_, i) => view.cellAt(x + (i % 3) * cell, y + Math.floor(i / 3) * cell, cell)).filter((c) => c.spread > 24).length;
}

export const recognizer: FaceRecognizer = { locate, track, mixedCells, sample };
