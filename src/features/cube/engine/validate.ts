import { z } from "zod";
import { CORNERS, EDGES, isOddPermutation, pieceColors } from "./cubies";
import { FACES, type Face } from "./geometry";
import { BLANK, CENTERS, COLOR_NAMES, normalize, type CubeState } from "./state";

export type IssueCode =
  | "incomplete" | "centers" | "color-count" | "invalid-piece" | "duplicate-piece"
  | "missing-piece" | "corner-twist" | "edge-flip" | "parity";

export interface Issue {
  code: IssueCode;
  message: string;
  /** Stickers worth checking. */
  facelets: number[];
}

/** For data from outside the app, such as local storage. */
export const cubeStateSchema = z
  .string()
  .regex(/^[URFDLB]{54}$/, "A cube needs 54 stickers in six colours")
  .refine((s) => validate(s).length === 0, "That cube cannot exist");

const label = (colors: readonly Face[]) => colors.map((c) => COLOR_NAMES[c]).join("–");
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Returns every problem found, or an empty array for a solvable cube. */
export function validate(input: CubeState): Issue[] {
  const blanks = Array.from(input).flatMap((c, i) => (c === BLANK ? [i] : []));
  if (blanks.length) {
    const n = blanks.length;
    return [{ code: "incomplete", message: `${n} sticker${n === 1 ? " still needs" : "s still need"} a colour.`, facelets: blanks }];
  }
  if (new Set(CENTERS.map((c) => input[c])).size !== 6) {
    return [{ code: "centers", message: "Each of the six centres must be a different colour.", facelets: CENTERS }];
  }

  const counts = FACES.flatMap((color): Issue[] => {
    const found = Array.from(input).flatMap((c, i) => (c === color ? [i] : []));
    if (found.length === 9) return [];
    const diff = found.length - 9;
    return [{
      code: "color-count",
      message: `There ${found.length === 1 ? "is" : "are"} ${found.length} ${COLOR_NAMES[color]} stickers, which is ${Math.abs(diff)} too ${diff > 0 ? "many" : "few"}.`,
      facelets: diff > 0 ? found : [],
    }];
  });
  if (counts.length) return counts;

  // Pieces are checked with centres at home, but described in the user's colours.
  const state = normalize(input);
  const original = new Map(CENTERS.map((c, i) => [FACES[i], input[c] as Face]));
  const name = (colors: readonly Face[]) => label(colors.map((c) => original.get(c)!));

  const issues: Issue[] = [];
  const read = (slots: number[][], kind: "corner" | "edge") => {
    const pieces: number[] = [];
    const turns: number[] = [];
    const seen = new Map<number, number[]>();
    slots.forEach((slot) => {
      const colors = slot.map((i) => state[i] as Face);
      const piece = slots.findIndex((p) => sameSet(pieceColors(p), colors) && new Set(colors).size === colors.length);
      if (piece < 0) {
        issues.push({
          code: "invalid-piece",
          message: `No ${kind} on a real cube is ${name(colors)}. Check those stickers.`,
          facelets: slot,
        });
        return;
      }
      const home = pieceColors(slots[piece]);
      const turn = colors.indexOf(home[0]);
      if (home.some((c, i) => colors[(i + turn) % slot.length] !== c)) {
        issues.push({
          code: "invalid-piece",
          message: `The ${name(colors)} corner has its colours in mirrored order. Two of its stickers are swapped.`,
          facelets: slot,
        });
      }
      seen.set(piece, [...(seen.get(piece) ?? []), ...slot]);
      pieces.push(piece);
      turns.push(turn);
    });
    for (const [piece, facelets] of seen) {
      if (facelets.length > slots[piece].length) {
        issues.push({
          code: "duplicate-piece",
          message: `The ${name(pieceColors(slots[piece]))} ${kind} appears ${facelets.length / slots[piece].length} times. There is only one on a real cube.`,
          facelets,
        });
      }
    }
    slots.forEach((slot, piece) => {
      if (!seen.has(piece)) {
        issues.push({ code: "missing-piece", message: `The ${name(pieceColors(slot))} ${kind} is missing.`, facelets: [] });
      }
    });
    return { pieces, turns };
  };

  const corners = read(CORNERS, "corner");
  const edges = read(EDGES, "edge");
  if (issues.length) return issues;

  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  if (sum(corners.turns) % 3) {
    issues.push({
      code: "corner-twist",
      message: "One corner is twisted in place, which turning can't cause. Check your corner stickers, or twist that corner back on the real cube.",
      facelets: [],
    });
  }
  if (sum(edges.turns) % 2) {
    issues.push({
      code: "edge-flip",
      message: "One edge is flipped in place, which turning can't cause. Look for an edge with its two colours the wrong way round.",
      facelets: [],
    });
  }
  if (isOddPermutation(corners.pieces) !== isOddPermutation(edges.pieces)) {
    issues.push({
      code: "parity",
      message: "Two pieces are swapped, which turning can't cause. Compare each face with your cube once more.",
      facelets: [],
    });
  }
  return issues;
}
