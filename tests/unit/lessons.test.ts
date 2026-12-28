import { describe, expect, it } from "vitest";
import { applyMove, applyMoves, FACELETS, invertAll, parseMoves, SOLVED } from "@/features/cube/engine";
import { LESSONS } from "@/features/learn/lessons";

const base = applyMove(SOLVED, "z2");
const alg = (id: string, i = 0) => parseMoves(LESSONS.find((l) => l.id === id)!.algorithms[i].moves);
/** Heights (y) of the layers in which any sticker changed. */
const touched = (state: string) => [...new Set(FACELETS.filter((f) => state[f.index] !== base[f.index]).map((f) => f.position[1]))].sort();
const changedPieces = (state: string, y: number) =>
  new Set(FACELETS.filter((f) => f.position[1] === y && state[f.index] !== base[f.index]).map((f) => f.position.join())).size;

describe("lesson algorithms do what the text says", () => {
  it.each(["yellow-cross", "yellow-edges", "place-corners"])("%s leaves the first two layers alone", (id) => {
    expect(touched(applyMoves(base, alg(id)))).toEqual([1]);
  });
  it.each([0, 1])("second-layer %i replaces one middle edge and keeps the first layer", (i) => {
    const after = applyMoves(base, alg("second-layer", i));
    expect(touched(after)).toEqual([0, 1]);
    expect(changedPieces(after, 0)).toBe(1);
  });
  it("yellow-edges keeps the back and right edges, as the text says to hold them", () => {
    const after = applyMoves(base, alg("yellow-edges"));
    const edges = FACELETS.filter((f) => f.position.filter((v) => v === 0).length === 1 && after[f.index] !== base[f.index]);
    expect(edges.map((f) => f.position.join()).sort()).toEqual(["-1,1,0", "0,1,1"]);
  });
  it("place-corners cycles three corners and keeps the front right one", () => {
    const after = applyMoves(base, alg("place-corners"));
    expect(changedPieces(after, 1)).toBe(3);
    expect(after[8]).toBe(base[8]);
  });
  it.each([["white-corners", 6], ["twist-corners", 6]] as const)("%s repeats back to the start", (id, times) => {
    expect(applyMoves(base, Array(times).fill(alg(id)).flat())).toBe(base);
  });
  const before = (id: string, i = 0, times = 1) => applyMoves(base, invertAll(Array(times).fill(alg(id, i)).flat()));
  it("yellow-cross starts from a line held left to right, or an L at the back left", () => {
    const yellow = (state: string) => [1, 3, 5, 7].filter((i) => state[i] === "D");
    expect(yellow(before("yellow-cross"))).toEqual([3, 5]);
    expect(yellow(before("yellow-cross", 0, 2))).toEqual([1, 3]);
  });
  it.each([0, 1])("second-layer %i picks up the edge at the top front, matching the front centre", (i) => {
    const state = before("second-layer", i);
    expect(state[19]).toBe(base[22]);
    expect(state[7]).toBe(base[i === 0 ? 13 : 40]);
  });
});
