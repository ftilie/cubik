import { create } from "zustand";
import { persist } from "zustand/middleware";
import { applyMove, cubeStateSchema, SOLVED, type CubeState, type Move } from "../engine";

/** The turn that produced the current state. The renderer animates it. */
export interface TurnEvent {
  id: number;
  move: Move;
  /** Duration in milliseconds. */
  ms: number;
}

/** `move` is null when a step jumped, for example a whole scramble or a reset. */
export interface HistoryEntry {
  before: CubeState;
  after: CubeState;
  move: Move | null;
}

interface CubeStore {
  state: CubeState;
  turn: TurnEvent | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  /** Turn a layer. Not recorded; callers decide what belongs in the history. */
  turnBy(move: Move, ms: number): void;
  /** Replace the state without animating. */
  jumpTo(state: CubeState): void;
  record(entry: HistoryEntry): void;
  setHistory(past: HistoryEntry[], future: HistoryEntry[]): void;
}

const LIMIT = 500;
let turnId = 0;
export const nextTurn = (move: Move, ms: number): TurnEvent => ({ id: ++turnId, move, ms });

export const useCubeStore = create<CubeStore>()(
  persist(
    (set) => ({
      state: SOLVED,
      turn: null,
      past: [],
      future: [],
      turnBy: (move, ms) => set((s) => ({ state: applyMove(s.state, move), turn: nextTurn(move, ms) })),
      jumpTo: (state) => set({ state, turn: null }),
      record: (entry) => set((s) => ({ past: [...s.past, entry].slice(-LIMIT), future: [] })),
      setHistory: (past, future) => set({ past, future }),
    }),
    {
      name: "cubik:cube",
      skipHydration: true,
      partialize: (s) => ({ state: s.state }),
      merge: (saved, current) => {
        const parsed = cubeStateSchema.safeParse((saved as { state?: unknown } | undefined)?.state);
        return parsed.success ? { ...current, state: parsed.data } : current;
      },
    },
  ),
);
