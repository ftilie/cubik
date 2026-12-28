import type { Face } from "./geometry";
import { SOLVED, type CubeState } from "./state";

const at = (name: string) => "URFDLB".indexOf(name[0]) * 9 + Number(name[1]) - 1;
const table = (text: string) => text.trim().split(/\s+/).map((piece) => piece.match(/../g)!.map(at));

/** Facelets of each corner, clockwise, starting from the U/D sticker. */
export const CORNERS = table("U9R1F3 U7F1L3 U1L1B3 U3B1R3 D3F9R7 D1L9F7 D7B9L7 D9R9B7");
/** Facelets of each edge, starting from the sticker that defines orientation. */
export const EDGES = table("U6R2 U8F2 U4L2 U2B2 D6R8 D2F8 D4L8 D8B8 F6R4 F4L6 B6L4 B4R6");

export const pieceColors = (facelets: readonly number[]) => facelets.map((i) => SOLVED[i] as Face);

export interface Cubies {
  corners: number[];
  cornerTwist: number[];
  edges: number[];
  edgeFlip: number[];
}

export function toState({ corners, cornerTwist, edges, edgeFlip }: Cubies): CubeState {
  const out = Array.from(SOLVED);
  const place = (slots: number[][], pieces: number[], turns: number[]) =>
    slots.forEach((slot, s) => {
      const colors = pieceColors(slots[pieces[s]]);
      colors.forEach((color, i) => (out[slot[(i + turns[s]) % slot.length]] = color));
    });
  place(CORNERS, corners, cornerTwist);
  place(EDGES, edges, edgeFlip);
  return out.join("");
}

export function isOddPermutation(p: readonly number[]): boolean {
  let odd = false;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) odd = !odd;
  return odd;
}

function randomInt(max: number): number {
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limit);
  return buffer[0] % max;
}

function shuffled(length: number): number[] {
  const out = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Random orientations whose sum is a multiple of `order`, as on a real cube. */
function randomTurns(length: number, order: number): number[] {
  const out = Array.from({ length: length - 1 }, () => randomInt(order));
  const sum = out.reduce((a, b) => a + b, 0);
  return [...out, (order - (sum % order)) % order];
}

/** Uniformly random over all 43 quintillion reachable positions. */
export function randomState(): CubeState {
  const corners = shuffled(8);
  const edges = shuffled(12);
  if (isOddPermutation(corners) !== isOddPermutation(edges)) [edges[0], edges[1]] = [edges[1], edges[0]];
  return toState({ corners, edges, cornerTwist: randomTurns(8, 3), edgeFlip: randomTurns(12, 2) });
}
