import { FACES, type Face } from "./geometry";
import { permutationOf, type Move } from "./moves";

/**
 * A cube is 54 characters in U R F D L B order. Each character is a colour, named
 * after the face it belongs to on a solved cube (U = white, R = red, F = green ...).
 */
export type CubeState = string;
/** A partly filled cube, where "-" marks a sticker whose colour is unknown. */
export type PartialState = string;

export const BLANK = "-";
export const SOLVED: CubeState = FACES.map((f) => f.repeat(9)).join("");
export const CENTERS = FACES.map((_, i) => i * 9 + 4);

export const COLOR_NAMES: Record<Face, string> = {
  U: "white", R: "red", F: "green", D: "yellow", L: "orange", B: "blue",
};

export function applyMove(state: CubeState, move: Move): CubeState {
  let next = "";
  for (const from of permutationOf(move)) next += state[from];
  return next;
}

export const applyMoves = (state: CubeState, moves: readonly Move[]) => moves.reduce(applyMove, state);

/** Every face is one colour. True whichever way up the cube is being held. */
export function isSolved(state: CubeState): boolean {
  return CENTERS.every((c) => {
    for (let i = c - 4; i <= c + 4; i++) if (state[i] !== state[c]) return false;
    return state[c] !== BLANK;
  });
}

/**
 * Rename colours so each centre matches the face it sits on. Slice moves and
 * rotations relocate centres; solvers expect them at home.
 */
export function normalize(state: CubeState): CubeState {
  const home = new Map(CENTERS.map((c, i) => [state[c], FACES[i]]));
  return Array.from(state, (color) => home.get(color) ?? color).join("");
}

/** Turn the whole cube until its centres are at home, keeping every real colour. */
export function upright(state: CubeState): CubeState {
  const settled = (s: CubeState) => CENTERS.every((c, i) => s[c] === FACES[i]);
  for (const tilt of ["", "x", "x2", "x'", "z", "z'"] as const) {
    let turned = tilt ? applyMove(state, tilt) : state;
    for (let i = 0; i < 4; i++) {
      if (settled(turned)) return turned;
      turned = applyMove(turned, "y");
    }
  }
  return state;
}

export const setAt = (state: string, index: number, color: string) =>
  state.slice(0, index) + color + state.slice(index + 1);
