import { create } from "zustand";
import { applyMove, type CubeState, type Move } from "@/features/cube/engine";

export interface Sequence {
  kind: "scramble" | "solution";
  moves: readonly Move[];
  /** states[i] is the cube after i moves, so any position can be shown exactly. */
  states: readonly CubeState[];
  /** What was on screen before this sequence, for undo. */
  origin: CubeState;
}

interface PlaybackStore {
  sequence: Sequence | null;
  index: number;
  playing: boolean;
  /** The turn that completed the solution, while the cube is still there. Jumping to the end doesn’t count. */
  finish: number | null;
}

export const usePlaybackStore = create<PlaybackStore>()(() => ({ sequence: null, index: 0, playing: false, finish: null }));

export function buildSequence(kind: Sequence["kind"], base: CubeState, moves: readonly Move[], origin = base): Sequence {
  const states = [base];
  for (const move of moves) states.push(applyMove(states[states.length - 1], move));
  return { kind, moves, states, origin };
}
