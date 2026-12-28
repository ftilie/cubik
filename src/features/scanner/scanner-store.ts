import { create } from "zustand";
import { FACES, type Face } from "@/features/cube/engine";
import type { Lab } from "./color";
import { recognizer, type Crop, type Pixels } from "./recognize";

export interface Photo {
  pixels: Pixels;
  url: string;
}

export interface Capture {
  photo: Photo;
  crop: Crop;
  /** False when the grid is only a guess and the user should place it. */
  confident: boolean;
  samples: Lab[];
  fixed: (Face | null)[];
}

interface ScannerStore {
  captures: Partial<Record<Face, Capture>>;
  active: Face;
  reviewing: boolean;
  setActive(face: Face): void;
  /** Saves a face and moves on to the next one that is missing. */
  save(face: Face, capture: Capture): void;
  saveAll(captures: Record<Face, Capture>): void;
  setReviewing(reviewing: boolean): void;
  restart(): void;
}

/** Reads the grid the recogniser found, or the one it was given. */
export const toCapture = (photo: Photo, crop: Crop, confident: boolean): Capture =>
  ({ photo, crop, confident, samples: recognizer.sample(photo.pixels, crop), fixed: Array(9).fill(null) });

/** A comfortable order to turn a cube in: once around, then top and bottom. */
export const SCAN_ORDER: readonly Face[] = ["F", "R", "B", "L", "U", "D"];

const start = { captures: {}, active: SCAN_ORDER[0], reviewing: false };

export const useScannerStore = create<ScannerStore>()((set) => ({
  ...start,
  setActive: (active) => set({ active }),
  save: (face, capture) =>
    set((s) => {
      const captures = { ...s.captures, [face]: capture };
      return { captures, active: SCAN_ORDER.find((f) => !captures[f]) ?? face };
    }),
  saveAll: (captures) => set({ captures }),
  setReviewing: (reviewing) => set({ reviewing }),
  restart: () => set(start),
}));

export const isComplete = (c: Partial<Record<Face, Capture>>): c is Record<Face, Capture> => FACES.every((f) => c[f]);
