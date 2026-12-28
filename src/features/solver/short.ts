import { applyMove, FACE_MOVES, invertAll, SOLVED, type CubeState, type Move } from "@/features/cube/engine";

const DEPTH = 3;

/** Every position within three moves of `start`, with a shortest way to reach it. */
function around(start: CubeState): Map<CubeState, Move[]> {
  const seen = new Map<CubeState, Move[]>([[start, []]]);
  let edge = [start];
  for (let depth = 0; depth < DEPTH; depth++) {
    const nextEdge: CubeState[] = [];
    for (const state of edge) {
      for (const move of FACE_MOVES) {
        const next = applyMove(state, move);
        if (seen.has(next)) continue;
        seen.set(next, [...seen.get(state)!, move]);
        nextEdge.push(next);
      }
    }
    edge = nextEdge;
  }
  return seen;
}

let home: Map<CubeState, Move[]> | undefined;

/**
 * Two-phase search doesn't look for the shortest answer, so it can take eight moves to
 * undo one. This finds the best solution of up to six moves by searching from both ends.
 */
export function shortSolution(state: CubeState): Move[] | null {
  home ??= around(SOLVED);
  let best: Move[] | null = null;
  for (const [middle, moves] of around(state)) {
    const rest = home.get(middle);
    if (rest && (!best || moves.length + rest.length < best.length)) best = [...moves, ...invertAll(rest)];
  }
  return best;
}
