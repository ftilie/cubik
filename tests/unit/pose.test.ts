import { Quaternion } from "three";
import { expect, it } from "vitest";
import { between, lookFrom, straighten, turnBetween, uprightOf, type Pose } from "@/features/cube/components/pose";

const home = lookFrom([0.62, 0.55, 0.86]);
let seed = 1;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const tumbled = Array.from({ length: 200 }, (): Pose => ({ turn: new Quaternion(random(), random(), random(), random()).normalize(), zoom: 1 }));

it("never turns the cube further than it has to", () => {
  for (const from of tumbled) {
    let travelled = 0;
    for (let i = 0; i < 20; i++) travelled += turnBetween(between(from, home, i / 20), between(from, home, (i + 1) / 20));
    expect(travelled).toBeCloseTo(turnBetween(from, home), 3);
    expect(travelled).toBeLessThanOrEqual(Math.PI + 1e-3);
  }
});

it("straightens to the nearest level pose", () => {
  for (const from of tumbled) {
    const level = straighten(from, home);
    expect(uprightOf(level).distanceTo(uprightOf(home))).toBeLessThan(1e-6);
    // No other level pose is nearer.
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI;
      const other = { turn: new Quaternion(0, Math.sin(angle), 0, Math.cos(angle)).multiply(home.turn), zoom: 1 };
      expect(turnBetween(from, level)).toBeLessThanOrEqual(turnBetween(from, other) + 1e-6);
    }
  }
});
