import { describe, expect, it } from "vitest";
import { FACES, randomState, SOLVED, validate, type Face } from "@/features/cube/engine";
import { assign } from "@/features/scanner/assign";
import { classify } from "@/features/scanner/color";
import { locate, sample } from "@/features/scanner/recognize";
import { identifyFaces, orient, reconstruct, type FaceScan } from "@/features/scanner/reconstruct";
import { photo } from "./synthetic";

const faceOf = (state: string, i: number) => state.slice(i * 9, i * 9 + 9);
const spin = (face: string, times: number) => {
  for (let i = 0; i < times; i++) face = [6, 3, 0, 7, 4, 1, 8, 5, 2].map((j) => face[j]).join("");
  return face;
};

function scan(state: string, light: [number, number, number], spins = [0, 0, 0, 0, 0, 0]) {
  return Object.fromEntries(FACES.map((face, i): [Face, FaceScan] => {
    const image = photo(spin(faceOf(state, i), spins[i]), { light, x: 60 + i * 20, y: 100 + i * 30, size: 220 + i * 12 });
    const { crop, puzzle } = locate(image);
    expect(puzzle).toBe("3x3");
    return [face, { samples: sample(image, crop), fixed: Array(9).fill(null) }];
  })) as Record<Face, FaceScan>;
}

it("assign finds the cheapest matching", () => {
  expect(assign([[4, 1, 3], [2, 0, 5], [3, 2, 2]])).toEqual([1, 0, 2]);
});

describe("locate", () => {
  it.each([[110, 170, 270], [20, 30, 180], [150, 300, 320]])("finds a face at %i,%i size %i", (x, y, size) => {
    const { crop, puzzle } = locate(photo("URFDLBURF", { x, y, size }));
    expect(puzzle).toBe("3x3");
    const tolerance = size / 3 / 5;
    expect(Math.abs(crop.x * 480 - x)).toBeLessThan(tolerance);
    expect(Math.abs(crop.y * 640 - y)).toBeLessThan(tolerance);
    expect(Math.abs(crop.size * 480 - size)).toBeLessThan(tolerance);
  });

  it("does not claim to see a cube on a blank wall", () => {
    const data = new Uint8ClampedArray(200 * 200 * 4).fill(180);
    expect(locate({ data, width: 200, height: 200 }).puzzle).toBe("unknown");
  });
});

describe("colours", () => {
  it.each([["daylight", [1, 1, 1]], ["warm", [1.08, 0.94, 0.74]], ["cool", [0.88, 0.98, 1.1]], ["dim", [0.55, 0.55, 0.55]]] as const)(
    "reads six faces in %s light",
    (_, light) => {
      for (let i = 0; i < 3; i++) {
        const state = randomState();
        expect(reconstruct(scan(state, [...light])).state).toBe(state);
      }
    },
  );

  it("classifies a single face without the others", () => {
    const image = photo("URFDLBURF");
    expect(sample(image, locate(image).crop).map(classify).join("")).toBe("URFDLBURF");
  });

  it("works out which photo is which face", () => {
    const scans = scan(randomState(), [1, 1, 1]);
    const order: Face[] = ["B", "D", "U", "L", "F", "R"];
    expect(identifyFaces(order.map((f) => scans[f].samples[4]))).toEqual(order);
  });

  it("keeps manual corrections", () => {
    const scans = scan(SOLVED, [1, 1, 1]);
    scans.U = { ...scans.U, fixed: ["R", ...Array(8).fill(null)] };
    expect(reconstruct(scans).state[0]).toBe("R");
  });
});

describe("orientation", () => {
  it("turns photos that were taken sideways", () => {
    let recovered = 0;
    for (let i = 0; i < 6; i++) {
      const state = randomState();
      const spins = [1, 0, 2, 0, 0, 3];
      const result = orient(FACES.map((_, f) => spin(faceOf(state, f), spins[f])).join(""));
      expect(result.valid).toBe(true);
      expect(validate(result.state)).toEqual([]);
      if (result.state === state) recovered++;
      else expect(result.ambiguous).toBe(true);
    }
    expect(recovered).toBeGreaterThan(3);
  });

  it("reports cubes that no rotation can fix", () => {
    const s = SOLVED.split("");
    [s[7], s[19]] = [s[19], s[7]];
    expect(orient(s.join("")).valid).toBe(false);
  });
});
