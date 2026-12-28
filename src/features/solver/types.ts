import type { CubeState, Move } from "@/features/cube/engine";

export interface Solution {
  moves: Move[];
  /** Time spent searching, in milliseconds. */
  elapsed: number;
}

export interface CubeSolver {
  solve(state: CubeState): Promise<Solution>;
}

export type SolverRequest = { id: number; state: CubeState };
export type SolverResponse = { id: number; solution: Solution } | { id: number; error: string };
