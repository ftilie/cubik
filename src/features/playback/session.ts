import { create } from "zustand";
import {
  applyMove, invert, invertAll, isSolved, randomState, SOLVED, suffixOf, type CubeState, type Move,
} from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { solver } from "@/features/solver/client";
import { usePreferences } from "@/lib/preferences";
import { visibleTimeout } from "@/lib/visible-timeout";
import { buildSequence, usePlaybackStore } from "./playback-store";

/**
 * Everything a user can do to the main cube. These functions coordinate the cube,
 * playback and solver so that components never have to keep them in step.
 */
export const useSolverStatus = create<{ status: "idle" | "solving" | "scrambling"; error: string | null }>()(() => ({
  status: "idle",
  error: null,
}));

const TURN_MS = 340;
const cube = useCubeStore;
const playback = usePlaybackStore;
let cancelTimer = () => {};
/** Bumped whenever the user does something, so late solver replies are dropped. */
let ticket = 0;

const stepMs = (move: Move) => {
  const base = playback.getState().sequence?.kind === "scramble" ? 190 : 560;
  return (base * (suffixOf(move) === "2" ? 1.4 : 1)) / usePreferences.getState().speed;
};

/** Close the current sequence, leaving what it did as one undoable step. */
function dismiss() {
  ticket++;
  cancelTimer();
  useSolverStatus.setState({ status: "idle", error: null });
  const { sequence } = playback.getState();
  if (!sequence) return;
  const { state, record } = cube.getState();
  if (state !== sequence.origin) record({ before: sequence.origin, after: state, move: null });
  playback.setState({ sequence: null, index: 0, playing: false });
}

export function turn(move: Move) {
  dismiss();
  const before = cube.getState().state;
  cube.getState().turnBy(move, TURN_MS);
  cube.getState().record({ before, after: applyMove(before, move), move });
}

export function undo() {
  dismiss();
  const { past, future, turnBy, jumpTo, setHistory } = cube.getState();
  const entry = past.at(-1);
  if (!entry) return;
  if (entry.move) turnBy(invert(entry.move), TURN_MS);
  else jumpTo(entry.before);
  setHistory(past.slice(0, -1), [...future, entry]);
}

export function redo() {
  dismiss();
  const { past, future, turnBy, jumpTo, setHistory } = cube.getState();
  const entry = future.at(-1);
  if (!entry) return;
  if (entry.move) turnBy(entry.move, TURN_MS);
  else jumpTo(entry.after);
  setHistory([...past, entry], future.slice(0, -1));
}

/** Replace the cube, for example with one from the editor or scanner. */
export function load(state: CubeState) {
  dismiss();
  const before = cube.getState().state;
  if (state === before) return;
  cube.getState().jumpTo(state);
  cube.getState().record({ before, after: state, move: null });
}

export const reset = () => load(SOLVED);

/** Uniform random-state scramble: pick a position, then find moves that lead to it. */
export async function scramble() {
  dismiss();
  const mine = ticket;
  useSolverStatus.setState({ status: "scrambling" });
  try {
    const { moves } = await solver.solve(randomState());
    if (mine !== ticket) return;
    const origin = cube.getState().state;
    cube.getState().jumpTo(SOLVED);
    playback.setState({ sequence: buildSequence("scramble", SOLVED, invertAll(moves), origin), index: 0 });
    useSolverStatus.setState({ status: "idle" });
    play();
  } catch (error) {
    fail(mine, error);
  }
}

/** Finds a solution and loads it, paused at the first move. */
export async function solve(): Promise<boolean> {
  dismiss();
  const mine = ticket;
  const { state } = cube.getState();
  if (isSolved(state)) return false;
  useSolverStatus.setState({ status: "solving" });
  try {
    const { moves } = await solver.solve(state);
    if (mine !== ticket) return false;
    playback.setState({ sequence: buildSequence("solution", state, moves), index: 0, playing: false });
    useSolverStatus.setState({ status: "idle" });
    return true;
  } catch (error) {
    fail(mine, error);
    return false;
  }
}

function fail(mine: number, error: unknown) {
  if (mine !== ticket) return;
  useSolverStatus.setState({ status: "idle", error: error instanceof Error ? error.message : "Something went wrong." });
}

function step(direction: 1 | -1): number {
  const { sequence, index } = playback.getState();
  if (!sequence) return 0;
  const next = index + direction;
  if (next < 0 || next > sequence.moves.length) return 0;
  const move = direction === 1 ? sequence.moves[index] : invert(sequence.moves[next]);
  const ms = stepMs(move);
  cube.getState().turnBy(move, ms);
  playback.setState({ index: next, playing: playback.getState().playing && next < sequence.moves.length });
  return ms;
}

export function pause() {
  cancelTimer();
  playback.setState({ playing: false });
}

export function next() {
  pause();
  step(1);
}

export function previous() {
  pause();
  step(-1);
}

export function seek(index: number) {
  pause();
  const { sequence } = playback.getState();
  if (!sequence) return;
  const target = Math.max(0, Math.min(index, sequence.moves.length));
  cube.getState().jumpTo(sequence.states[target]);
  playback.setState({ index: target });
}

/** The cube has left the screen: hold a solution where it is, and finish a scramble. */
export function rest() {
  const { sequence, playing } = playback.getState();
  if (sequence?.kind === "scramble" && playing) seek(sequence.moves.length);
  else pause();
}

/** Plays from the current move, or from the start if already at the end. */
export function play() {
  const { sequence, index } = playback.getState();
  if (!sequence) return;
  if (index >= sequence.moves.length) seek(0);
  cancelTimer();
  playback.setState({ playing: true });
  const tick = () => {
    const ms = step(1);
    if (playback.getState().playing) {
      cancelTimer = visibleTimeout(tick, ms + (sequence.kind === "solution" ? 160 / usePreferences.getState().speed : 0));
    }
  };
  tick();
}
