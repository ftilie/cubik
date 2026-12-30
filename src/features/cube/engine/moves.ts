import { FACELETS, faceletAt, quarterTurn, type Axis, type Vec3 } from "./geometry";

/** Face turns, slice turns and whole-cube rotations. */
export const BASES = ["U", "R", "F", "D", "L", "B", "M", "E", "S", "x", "y", "z"] as const;
export type Base = (typeof BASES)[number];
export type Suffix = "" | "'" | "2";
export type Move = `${Base}${Suffix}`;

export interface Turn {
  axis: Axis;
  layers: readonly number[];
  /** Signed quarter turns about the positive axis (right-hand rule). */
  quarters: number;
}

const ALL = [-1, 0, 1];
const TURNS: Record<Base, Turn> = {
  U: { axis: 1, layers: [1], quarters: -1 },
  R: { axis: 0, layers: [1], quarters: -1 },
  F: { axis: 2, layers: [1], quarters: -1 },
  D: { axis: 1, layers: [-1], quarters: 1 },
  L: { axis: 0, layers: [-1], quarters: 1 },
  B: { axis: 2, layers: [-1], quarters: 1 },
  M: { axis: 0, layers: [0], quarters: 1 },
  E: { axis: 1, layers: [0], quarters: 1 },
  S: { axis: 2, layers: [0], quarters: -1 },
  x: { axis: 0, layers: ALL, quarters: -1 },
  y: { axis: 1, layers: ALL, quarters: -1 },
  z: { axis: 2, layers: ALL, quarters: -1 },
};

export const FACE_MOVES = (["U", "R", "F", "D", "L", "B"] as const).flatMap((b) =>
  (["", "'", "2"] as const).map((s) => `${b}${s}` as Move),
);

export const baseOf = (move: Move) => move[0] as Base;
export const suffixOf = (move: Move) => move.slice(1) as Suffix;

export function turnOf(move: Move): Turn {
  const turn = TURNS[baseOf(move)];
  const suffix = suffixOf(move);
  return { ...turn, quarters: turn.quarters * (suffix === "2" ? 2 : suffix === "'" ? -1 : 1) };
}

export function invert(move: Move): Move {
  const suffix = suffixOf(move);
  return `${baseOf(move)}${suffix === "2" ? "2" : suffix === "'" ? "" : "'"}`;
}

export const invertAll = (moves: readonly Move[]) => moves.map(invert).reverse();

/**
 * Shortens a sequence without changing what it does: R R becomes R2, and R R' disappears.
 * Moves about the same axis can swap places, so R L R' becomes L.
 */
export function simplify(moves: readonly Move[]): Move[] {
  const out: Move[] = [];
  for (const move of moves) {
    let at = out.length - 1;
    while (at >= 0 && baseOf(out[at]) !== baseOf(move) && turnOf(out[at]).axis === turnOf(move).axis) at--;
    if (at < 0 || baseOf(out[at]) !== baseOf(move)) {
      out.push(move);
      continue;
    }
    const count = (m: Move) => ({ "": 1, "2": 2, "'": 3 })[suffixOf(m)];
    const total = (count(out[at]) + count(move)) % 4;
    if (total) out[at] = `${baseOf(move)}${(["", "2", "'"] as const)[total - 1]}`;
    else out.splice(at, 1);
  }
  return out;
}

const PATTERN = /^[URFDLBMESxyz](?:'|2)?$/;
export const isMove = (token: string): token is Move => PATTERN.test(token);

export function parseMoves(text: string): Move[] {
  const tokens = text.replace(/[’`]/g, "'").split(/\s+/).filter(Boolean);
  return tokens.map((token) => {
    if (!isMove(token)) throw new Error(`"${token}" is not a cube move`);
    return token;
  });
}

/** The single-layer move that turns `layer` of `axis` by `sign` quarter turns. */
export function moveFor(axis: Axis, layer: number, sign: 1 | -1): Move {
  const base = BASES.find((b) => TURNS[b].axis === axis && TURNS[b].layers.length === 1 && TURNS[b].layers[0] === layer)!;
  return TURNS[base].quarters === sign ? base : `${base}'`;
}

/** next[i] = previous[permutation[i]] */
const PERMUTATIONS = new Map<Move, readonly number[]>();

export function permutationOf(move: Move): readonly number[] {
  let permutation = PERMUTATIONS.get(move);
  if (!permutation) {
    const { axis, layers, quarters } = turnOf(move);
    const next = FACELETS.map((f) => f.index);
    const times = (quarters + 4) % 4;
    for (const f of FACELETS) {
      if (!layers.includes(f.position[axis])) continue;
      let position: Vec3 = f.position;
      let normal: Vec3 = f.normal;
      for (let i = 0; i < times; i++) {
        position = quarterTurn(position, axis);
        normal = quarterTurn(normal, axis);
      }
      next[faceletAt(position, normal)] = f.index;
    }
    permutation = next;
    PERMUTATIONS.set(move, permutation);
  }
  return permutation;
}

const NAMES: Record<Base, string> = {
  U: "top face", R: "right face", F: "front face", D: "bottom face", L: "left face", B: "back face",
  M: "middle slice (between left and right)", E: "equator slice (between top and bottom)",
  S: "standing slice (between front and back)",
  x: "whole cube, as if turning the right face,", y: "whole cube, as if turning the top face,",
  z: "whole cube, as if turning the front face,",
};

export function describe(move: Move): string {
  const suffix = suffixOf(move);
  const how = suffix === "2" ? "halfway round (180°)" : suffix === "'" ? "counterclockwise" : "clockwise";
  return `Turn the ${NAMES[baseOf(move)]} ${how}.`;
}
