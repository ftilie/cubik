import { beforeAll, describe, expect, it } from "vitest";
import { applyMoves, invertAll, isSolved, parseMoves, randomState, setAt, SOLVED } from "@/features/cube/engine";
import { kociemba, warmUp } from "@/features/solver/kociemba";

beforeAll(warmUp, 60_000);

describe("kociemba", () => {
  it("returns nothing for a solved cube", () => expect(kociemba(SOLVED).moves).toEqual([]));

  it("solves known positions", () => {
    for (const alg of ["R", "R U R' U'", "R L U2 F' B D2", "M E S", "x R U"]) {
      const start = applyMoves(SOLVED, parseMoves(alg));
      expect(isSolved(applyMoves(start, kociemba(start).moves))).toBe(true);
    }
  });

  it("solves random states in 22 moves or fewer, and inverts into scrambles", () => {
    for (let i = 0; i < 40; i++) {
      const start = randomState();
      const { moves } = kociemba(start);
      expect(moves.length).toBeLessThanOrEqual(22);
      expect(applyMoves(start, moves)).toBe(SOLVED);
      expect(applyMoves(SOLVED, invertAll(moves))).toBe(start);
    }
  });

  it("finds the shortest answer when a few moves are enough", () => {
    for (const alg of ["F", "R2", "R U", "F2 D L'", "R U R' U'", "R U F' L2 B D'"]) {
      const moves = parseMoves(alg);
      expect(kociemba(applyMoves(SOLVED, moves)).moves).toHaveLength(moves.length);
    }
  });

  it("explains impossible cubes", () => {
    expect(() => kociemba(setAt(SOLVED, 0, "R"))).toThrow("too few");
  });
});
