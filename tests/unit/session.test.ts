import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyMoves, isSolved, parseMoves, SOLVED, validate } from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { usePlaybackStore } from "@/features/playback/playback-store";
import * as session from "@/features/playback/session";

vi.mock("@/features/solver/client", async () => {
  const { kociemba } = await import("@/features/solver/kociemba");
  return { solver: { solve: async (s: string) => kociemba(s) } };
});

const cube = () => useCubeStore.getState().state;
const playback = () => usePlaybackStore.getState();

beforeEach(() => {
  session.reset();
  useCubeStore.setState({ state: SOLVED, past: [], future: [] });
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

it("undoes and redoes turns", () => {
  session.turn("R");
  session.turn("U2");
  const after = cube();
  session.undo();
  expect(cube()).toBe(applyMoves(SOLVED, ["R"]));
  session.undo();
  session.undo();
  expect(cube()).toBe(SOLVED);
  session.redo();
  session.redo();
  expect(cube()).toBe(after);
});

it("scrambles, solves and plays to a solved cube", async () => {
  await session.scramble();
  await vi.runAllTimersAsync();
  const scrambled = cube();
  expect(isSolved(scrambled)).toBe(false);
  expect(validate(scrambled)).toEqual([]);

  expect(await session.solve()).toBe(true);
  const { sequence } = playback();
  expect(playback()).toMatchObject({ index: 0, playing: false });
  session.play();
  await vi.runAllTimersAsync();
  expect(isSolved(cube())).toBe(true);
  expect(playback()).toMatchObject({ index: sequence!.moves.length, playing: false });

  // A whole solution, then a whole scramble, undo as single steps.
  session.undo();
  expect(cube()).toBe(scrambled);
  session.undo();
  expect(cube()).toBe(SOLVED);
});

it("stays in step with the cube however playback is driven", async () => {
  session.load(applyMoves(SOLVED, parseMoves("R U F2 L' D")));
  await session.solve();
  const { states, moves } = playback().sequence!;
  const actions = [session.next, session.previous, session.play, session.pause, () => session.seek(3), () => session.seek(99), session.previous];
  for (let i = 0; i < 300; i++) {
    actions[(i * i + 3 * i) % actions.length]();
    await vi.advanceTimersByTimeAsync((i * 137) % 900);
    expect(cube()).toBe(states[playback().index]);
  }
  expect(moves.length).toBeGreaterThan(0);
});

it("drops the solution when the user turns the cube", async () => {
  session.turn("R");
  await session.solve();
  session.play();
  session.turn("U");
  await vi.runAllTimersAsync();
  expect(playback().sequence).toBeNull();
  session.undo();
  session.undo();
  session.undo();
  expect(cube()).toBe(SOLVED);
});

it("holds a solution and finishes a scramble when the cube leaves the screen", async () => {
  await session.scramble();
  await vi.advanceTimersByTimeAsync(400);
  session.rest();
  const scramble = playback().sequence!;
  expect(cube()).toBe(scramble.states.at(-1));

  await session.solve();
  session.play();
  await vi.advanceTimersByTimeAsync(1500);
  session.rest();
  const { index } = playback();
  await vi.runAllTimersAsync();
  expect(playback()).toMatchObject({ index, playing: false });
  expect(cube()).toBe(playback().sequence!.states[index]);
});

it("ignores a solver reply that arrives after the cube changed", async () => {
  session.turn("R");
  const pending = session.solve();
  session.turn("U");
  expect(await pending).toBe(false);
  expect(playback().sequence).toBeNull();
});
