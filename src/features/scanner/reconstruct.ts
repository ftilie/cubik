import { FACES, validate, type CubeState, type Face } from "@/features/cube/engine";
import { assign } from "./assign";
import { costs, relativeCost, type Lab } from "./color";

export interface FaceScan {
  samples: readonly Lab[];
  /** Colours the user corrected by hand. These are never changed. */
  fixed: readonly (Face | null)[];
}

export interface Reconstruction {
  state: CubeState;
  valid: boolean;
  /** Faces whose photo was taken at a different angle and has been turned. */
  rotated: Face[];
  /** More than one cube fits the photos, so the user should compare it closely. */
  ambiguous: boolean;
}

/** Works out which photo shows which face, from the centre colours. */
export function identifyFaces(centers: readonly Lab[]): Face[] {
  return assign(centers.map((lab) => FACES.map((face) => costs(lab)[face]))).map((i) => FACES[i]);
}

/**
 * Colours all 54 stickers together. A cube has exactly nine of each colour, so an
 * unclear red is settled by whether the oranges are already accounted for.
 */
export function assignColors(scans: Record<Face, FaceScan>): string {
  const out: string[] = Array(54).fill("");
  const left = Object.fromEntries(FACES.map((f) => [f, 9])) as Record<Face, number>;
  const open: { index: number; lab: Lab }[] = [];
  FACES.forEach((face, f) => {
    for (let i = 0; i < 9; i++) {
      const color = i === 4 ? face : scans[face].fixed[i];
      if (color) {
        out[f * 9 + i] = color;
        left[color]--;
      } else open.push({ index: f * 9 + i, lab: scans[face].samples[i] });
    }
  });
  // If corrections used a colour more than nine times, let the rest go over as well.
  const slots = FACES.flatMap((face) => Array<Face>(Math.max(0, left[face])).fill(face));
  const chosen = assign(open.map(({ lab }) => {
    const cost = Object.fromEntries(FACES.map((f) => [f, relativeCost(lab, scans[f].samples[4], f)]));
    return slots.concat(open.length > slots.length ? Array<Face>(open.length - slots.length).fill("U") : []).map((f) => cost[f]);
  }));
  open.forEach(({ index }, i) => (out[index] = slots[chosen[i]] ?? "U"));
  return out.join("");
}

const TURN = [6, 3, 0, 7, 4, 1, 8, 5, 2];
const rotations = (face: string) => {
  const out = [face];
  for (let i = 0; i < 3; i++) out.push(TURN.map((from) => out[i][from]).join(""));
  return out;
};

/** Turns photos until the cube is one that can exist, preferring the fewest turns. */
export function orient(colors: string): Reconstruction {
  if (validate(colors).length === 0) return { state: colors, valid: true, rotated: [], ambiguous: false };
  const options = FACES.map((_, f) => rotations(colors.slice(f * 9, f * 9 + 9)));
  const found = new Map<string, number[]>();
  for (let code = 0; code < 4 ** 6; code++) {
    const turns = FACES.map((_, f) => (code >> (f * 2)) & 3);
    const state = turns.map((t, f) => options[f][t]).join("");
    const known = found.get(state);
    const count = (t: number[]) => t.filter(Boolean).length;
    if (known ? count(turns) < count(known) : validate(state).length === 0) found.set(state, turns);
  }
  const ranked = [...found].sort(([, a], [, b]) => a.filter(Boolean).length - b.filter(Boolean).length);
  if (!ranked.length) return { state: colors, valid: false, rotated: [], ambiguous: false };
  const [state, turns] = ranked[0];
  return { state, valid: true, rotated: FACES.filter((_, f) => turns[f]), ambiguous: ranked.length > 1 };
}

export const reconstruct = (scans: Record<Face, FaceScan>) => orient(assignColors(scans));
