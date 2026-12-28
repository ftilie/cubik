import { FACES, type Face } from "@/features/cube/engine";

export type Lab = readonly [number, number, number];

const linear = (v: number) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export function rgbToLab(red: number, green: number, blue: number): Lab {
  const r = linear(red), g = linear(green), b = linear(blue);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Typical Lab hue angles, in degrees. White is recognised by its lack of colour. */
const HUES: Partial<Record<Face, number>> = { R: 28, L: 54, D: 92, F: 148, B: 282 };

/**
 * How poorly a sample fits each colour. Uses hue rather than brightness, because
 * brightness depends mostly on the room.
 */
export function costs([, a, b]: Lab): Record<Face, number> {
  const chroma = Math.hypot(a, b);
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const out = {} as Record<Face, number>;
  for (const face of FACES) {
    const target = HUES[face];
    if (target === undefined) out[face] = chroma / 22;
    else {
      const gap = Math.abs(((hue - target + 540) % 360) - 180);
      out[face] = gap / 24 + Math.max(0, 34 - chroma) / 14;
    }
  }
  return out;
}

export function classify(lab: Lab): Face {
  const cost = costs(lab);
  return FACES.reduce((best, face) => (cost[face] < cost[best] ? face : best));
}

const distance = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * 0.5, p[1] - q[1], p[2] - q[2]);

/** Fit against a known sticker from the same cube, backed up by the general rule. */
export function relativeCost(sample: Lab, reference: Lab, face: Face): number {
  return distance(sample, reference) / 24 + 0.5 * Math.min(costs(sample)[face], 4);
}
