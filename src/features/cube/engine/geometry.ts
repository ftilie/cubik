/**
 * Sticker geometry. Facelets are indexed 0-53 in the standard U R F D L B order,
 * nine per face, row by row. Each one has a cubie position and an outward normal
 * in a right-handed space where +x is Right, +y is Up and +z is Front.
 *
 * Both the move permutations and the 3D renderer are derived from this table.
 */
export type Vec3 = readonly [number, number, number];

export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
export type Face = (typeof FACES)[number];

export interface Facelet {
  readonly index: number;
  readonly face: Face;
  readonly position: Vec3;
  readonly normal: Vec3;
}

const LAYOUT: Record<Face, { normal: Vec3; at: (row: number, col: number) => Vec3 }> = {
  U: { normal: [0, 1, 0], at: (r, c) => [c - 1, 1, r - 1] },
  R: { normal: [1, 0, 0], at: (r, c) => [1, 1 - r, 1 - c] },
  F: { normal: [0, 0, 1], at: (r, c) => [c - 1, 1 - r, 1] },
  D: { normal: [0, -1, 0], at: (r, c) => [c - 1, -1, 1 - r] },
  L: { normal: [-1, 0, 0], at: (r, c) => [-1, 1 - r, c - 1] },
  B: { normal: [0, 0, -1], at: (r, c) => [1 - c, 1 - r, -1] },
};

export const FACELETS: readonly Facelet[] = FACES.flatMap((face, f) =>
  Array.from({ length: 9 }, (_, i) => ({
    index: f * 9 + i,
    face,
    position: LAYOUT[face].at(Math.floor(i / 3), i % 3),
    normal: LAYOUT[face].normal,
  })),
);

const key = (p: Vec3, n: Vec3) => `${p.join()}|${n.join()}`;
const INDEX = new Map(FACELETS.map((f) => [key(f.position, f.normal), f.index]));

export function faceletAt(position: Vec3, normal: Vec3): number {
  const index = INDEX.get(key(position, normal));
  if (index === undefined) throw new Error("No facelet at that position");
  return index;
}

export type Axis = 0 | 1 | 2;

/** Rotate by a positive (right-hand rule) quarter turn about an axis. */
export function quarterTurn([x, y, z]: Vec3, axis: Axis): Vec3 {
  // `+ 0` normalises -0 so that keys compare equal.
  if (axis === 0) return [x, -z + 0, y];
  if (axis === 1) return [z, y, -x + 0];
  return [-y + 0, x, z];
}
