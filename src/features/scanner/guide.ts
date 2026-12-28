import type { Face } from "@/features/cube/engine";
import type { Puzzle } from "./recognize";

export const GUIDE: Record<Face, string> = {
  F: "Hold the cube with white on top and green facing the camera.",
  R: "Keep white on top. Turn the whole cube so red faces the camera.",
  B: "Keep white on top. Turn it again so blue faces the camera.",
  L: "Keep white on top. Turn it once more so orange faces the camera.",
  U: "Go back to green in front, then tip the cube toward you so white faces the camera and green is at the bottom.",
  D: "From green in front, tip the cube away so yellow faces the camera and green is at the top.",
};

/** Why a puzzle is turned away, or null if it may be a 3×3. */
export const refusal = (puzzle: Puzzle): string | null =>
  puzzle === "larger" ? "This looks like a 4×4 or larger cube. Cubik only solves 3×3 cubes."
  : puzzle === "smaller" ? "This looks like a 2×2 cube. Cubik only solves 3×3 cubes."
  : null;

/** With this many squares covering more than one colour, the grid isn't on a 3×3 face. */
export const MAX_MIXED = 2;
