import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyMoves, invert, isSolved, parseMoves, simplify, SOLVED, validate } from "@/features/cube/engine";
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

describe("turning the cube by hand during a solution", () => {
  const start = async () => {
    session.load(applyMoves(SOLVED, parseMoves("R U F2 L' D B2 U'")));
    await session.solve();
    return playback().sequence!.moves;
  };
  const inStep = () => expect(cube()).toBe(playback().sequence!.states[playback().index]);

  it("follows the right moves to a solved cube, with half turns as two quarters", async () => {
    const moves = await start();
    expect(moves.some((m) => m.endsWith("2"))).toBe(true);
    for (const [i, move] of moves.entries()) {
      if (move.endsWith("2")) {
        session.turn(move[0] as "U");
        inStep();
        session.turn(move[0] as "U");
      } else session.turn(move);
      inStep();
      expect(playback()).toMatchObject({ index: i + 1, sequence: { moves } });
    }
    expect(isSolved(cube())).toBe(true);
  });

  it("asks for wrong turns to be put back, then carries on", async () => {
    const moves = await start();
    session.turn(moves[0]);
    const axis = (m: string) => "UDE RLM FBS".split(" ").findIndex((group) => group.includes(m[0]));
    const wrong = parseMoves("U R F").filter((m) => axis(m) !== axis(moves[0]) && axis(m) !== axis(moves[1]))[0] ?? "S";
    session.turn(wrong);
    inStep();
    expect(playback().sequence!.moves[playback().index]).toBe(invert(wrong));
    session.turn(invert(wrong));
    expect(playback()).toMatchObject({ index: 1, sequence: { moves } });

    // The previous button and undo take a mistake back just as well.
    for (const back of [session.previous, session.undo]) {
      session.turn(wrong);
      back();
      inStep();
      expect(playback()).toMatchObject({ index: 1, sequence: { moves } });
    }

    session.turn(wrong);
    session.play();
    await vi.runAllTimersAsync();
    expect(isSolved(cube())).toBe(true);
  });

  it("pauses playback and stays solvable whatever is turned", async () => {
    await start();
    session.play();
    for (const move of parseMoves("U M' R2 L S F' E B D2 U")) {
      session.turn(move);
      expect(playback().playing).toBe(false);
      inStep();
    }
    session.play();
    await vi.runAllTimersAsync();
    expect(isSolved(cube())).toBe(true);
  });
});

it("simplifies moves without changing what they do", () => {
  expect(simplify(parseMoves("R R"))).toEqual(["R2"]);
  expect(simplify(parseMoves("U F F' U' R"))).toEqual(["R"]);
  expect(simplify(parseMoves("R L R'"))).toEqual(["L"]);
  expect(simplify(parseMoves("R U R'"))).toEqual(["R", "U", "R'"]);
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

describe("finishing a solution", () => {
  const load = async (moves: string) => {
    session.load(applyMoves(SOLVED, parseMoves(moves)));
    await session.solve();
  };

  it("counts when stepping, playing or turning by hand, each time anew", async () => {
    await load("R U");
    session.next();
    expect(playback().finish).toBeNull();
    session.next();
    const first = playback().finish;
    expect(first).not.toBeNull();
    session.previous();
    expect(playback().finish).toBeNull();
    session.turn(playback().sequence!.moves[1]);
    const second = playback().finish;
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    session.play();
    await vi.runAllTimersAsync();
    expect(playback().finish).not.toBeNull();
    expect(playback().finish).not.toBe(second);
    session.reset();
    expect(playback().finish).toBeNull();
  });

  it("does not count when jumping to the end, or for a scramble", async () => {
    await load("R U");
    session.seek(2);
    expect(playback().finish).toBeNull();
    await session.scramble();
    await vi.runAllTimersAsync();
    expect(playback().finish).toBeNull();
  });
});
