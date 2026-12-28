import Cube from "cubejs";
import { applyMoves, isSolved, normalize, parseMoves, validate, type CubeState } from "@/features/cube/engine";
import { shortSolution } from "./short";
import type { Solution } from "./types";

let ready = false;

/** Builds the pruning tables. Takes a second or two, once. */
export function warmUp() {
  if (!ready) Cube.initSolver();
  ready = true;
}

/** Synchronous two-phase solve. Run it in a worker, not on the main thread. */
export function kociemba(state: CubeState): Solution {
  const [issue] = validate(state);
  if (issue) throw new Error(issue.message);
  if (isSolved(state)) return { moves: [], elapsed: 0 };

  warmUp();
  const started = performance.now();
  const upright = normalize(state);
  const moves = shortSolution(upright) ?? parseMoves(Cube.fromString(upright).solve() ?? "");
  // Never trust the library blindly: replay the answer on our own engine.
  if (!isSolved(applyMoves(state, moves))) throw new Error("The solver returned a solution that doesn't work. Please try again.");
  return { moves, elapsed: performance.now() - started };
}
