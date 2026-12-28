import { describe as group, expect, it } from "vitest";
import {
  applyMove, applyMoves, BASES, CORNERS, cubeStateSchema, describe, EDGES, FACE_MOVES, invert, invertAll, isSolved,
  moveFor, normalize, parseMoves, randomState, setAt, SOLVED, turnOf, upright, validate, type Move,
} from "@/features/cube/engine";

const codes = (state: string) => validate(state).map((i) => i.code);
const swap = (state: string, a: number, b: number) => setAt(setAt(state, a, state[b]), b, state[a]);

group("moves", () => {
  it("starts solved", () => expect(isSolved(SOLVED)).toBe(true));

  // Reference values from the Kociemba facelet convention, independent of our geometry.
  it.each([
    ["U", "UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB"],
    ["R", "UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB"],
    ["F", "UUUUUULLLURRURRURRFFFFFFFFFRRRDDDDDDLLDLLDLLDBBBBBBBBB"],
    ["D", "UUUUUUUUURRRRRRFFFFFFFFFLLLDDDDDDDDDLLLLLLBBBBBBBBBRRR"],
    ["L", "BUUBUUBUURRRRRRRRRUFFUFFUFFFDDFDDFDDLLLLLLLLLBBDBBDBBD"],
    ["B", "RRRUUUUUURRDRRDRRDFFFFFFFFFDDDDDDLLLULLULLULLBBBBBBBBB"],
  ] as [Move, string][])("%s matches the standard convention", (move, expected) => {
    expect(applyMove(SOLVED, move)).toBe(expected);
  });

  it.each(BASES)("%s: inverse, double and four-fold identities", (base) => {
    const start = randomState();
    expect(applyMoves(start, [base, `${base}'`])).toBe(start);
    expect(applyMoves(start, [base, base])).toBe(applyMove(start, `${base}2`));
    expect(applyMoves(start, [base, base, base, base])).toBe(start);
    expect(applyMoves(start, [base, base, base])).toBe(applyMove(start, `${base}'`));
  });

  it("sexy move has order six", () => {
    const alg = parseMoves("R U R' U'");
    expect(applyMoves(SOLVED, Array(6).fill(alg).flat())).toBe(SOLVED);
    expect(applyMoves(SOLVED, alg)).not.toBe(SOLVED);
  });

  it("slices equal opposite face turns plus a rotation", () => {
    const s = randomState();
    expect(applyMove(s, "M")).toBe(applyMoves(s, parseMoves("R L' x'")));
    expect(applyMove(s, "E")).toBe(applyMoves(s, parseMoves("U D' y'")));
    expect(applyMove(s, "S")).toBe(applyMoves(s, parseMoves("F' B z")));
  });

  it("inverts, parses and describes", () => {
    expect(invertAll(parseMoves("R U2 F’"))).toEqual(["F", "U2", "R'"]);
    expect(invert("M2")).toBe("M2");
    expect(() => parseMoves("R Q")).toThrow('"Q"');
    expect(describe("R'")).toBe("Turn the right face counterclockwise.");
  });

  it("moveFor round-trips turnOf", () => {
    for (const m of FACE_MOVES.filter((m) => !m.endsWith("2"))) {
      const t = turnOf(m);
      expect(moveFor(t.axis, t.layers[0], t.quarters as 1 | -1)).toBe(m);
    }
  });
});

group("state", () => {
  it("is solved in any orientation, and normalises", () => {
    const turned = applyMoves(SOLVED, ["x", "y'"]);
    expect(turned).not.toBe(SOLVED);
    expect(isSolved(turned)).toBe(true);
    expect(normalize(turned)).toBe(SOLVED);
  });

  it("stands any cube upright without changing it", () => {
    for (const a of ["x", "x2", "x'", "z", "z'", "y2"] as const) for (const b of ["y", "y2", "y'"] as const) {
      const s = randomState();
      expect(upright(applyMoves(s, [a, b]))).toBe(s);
    }
  });

  it("random states are valid and varied", () => {
    const states = Array.from({ length: 300 }, randomState);
    expect(new Set(states).size).toBe(300);
    for (const s of states) expect(validate(s)).toEqual([]);
  });

  it("serialised states are checked on the way in", () => {
    const s = randomState();
    expect(cubeStateSchema.parse(JSON.parse(JSON.stringify(s)))).toBe(s);
    expect(cubeStateSchema.safeParse("nope").success).toBe(false);
    expect(cubeStateSchema.safeParse(swap(SOLVED, 5, 10)).success).toBe(false);
  });
});

group("validate", () => {
  it("accepts any state reachable by moves, slices included", () => {
    let s = SOLVED;
    for (let i = 0; i < 200; i++) {
      s = applyMove(s, BASES[(i * 7) % 12]);
      expect(validate(s)).toEqual([]);
    }
  });
  it("incomplete", () => {
    expect(validate(setAt(SOLVED, 0, "-"))).toMatchObject([{ code: "incomplete", facelets: [0], message: "1 sticker still needs a colour." }]);
  });
  it("repeated centres", () => expect(codes(setAt(SOLVED, 4, "R"))).toEqual(["centers"]));
  it("colour counts", () => {
    const issues = validate(setAt(SOLVED, 0, "R"));
    expect(issues.map((i) => i.message)).toEqual([
      "There are 8 white stickers, which is 1 too few.",
      "There are 10 red stickers, which is 1 too many.",
    ]);
  });
  it("impossible, duplicate and missing pieces", () => {
    // White-red edge becomes white-green, white-green becomes white-red... then a clash.
    const dup = swap(SOLVED, EDGES[0][1], EDGES[5][1]); // UR -> UF twin, DF -> DR twin
    expect(new Set(codes(dup))).toEqual(new Set(["duplicate-piece", "missing-piece"]));
    expect(codes(swap(SOLVED, EDGES[0][1], EDGES[4][0]))).toContain("invalid-piece");
  });
  it("mirrored corner", () => {
    expect(codes(swap(SOLVED, CORNERS[0][1], CORNERS[0][2]))).toEqual(["invalid-piece"]);
  });
  it("twisted corner, flipped edge, swapped pieces", () => {
    const [a, b, c] = CORNERS[0];
    const twisted = setAt(setAt(setAt(SOLVED, a, "R"), b, "F"), c, "U");
    expect(codes(twisted)).toEqual(["corner-twist"]);
    expect(codes(swap(SOLVED, ...(EDGES[0] as [number, number])))).toEqual(["edge-flip"]);
    expect(codes(swap(SOLVED, EDGES[0][1], EDGES[1][1]))).toEqual(["parity"]);
  });
});
