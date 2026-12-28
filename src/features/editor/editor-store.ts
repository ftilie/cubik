import { create } from "zustand";
import { BLANK, CENTERS, FACES, setAt, SOLVED, type Face, type PartialState } from "@/features/cube/engine";

export const EMPTY: PartialState = Array.from(SOLVED, (c, i) => (CENTERS.includes(i) ? c : BLANK)).join("");

interface EditorStore {
  stickers: PartialState;
  color: Face;
  setColor(color: Face): void;
  paint(facelet: number): void;
  clearFace(face: Face): void;
  load(stickers: PartialState): void;
}

export const useEditorStore = create<EditorStore>()((set) => ({
  stickers: EMPTY,
  color: "U",
  setColor: (color) => set({ color }),
  paint: (facelet) =>
    set((s) => {
      if (CENTERS.includes(facelet)) return s;
      // Painting a sticker its own colour erases it.
      return { stickers: setAt(s.stickers, facelet, s.stickers[facelet] === s.color ? BLANK : s.color) };
    }),
  clearFace: (face) =>
    set((s) => {
      const from = FACES.indexOf(face) * 9;
      return { stickers: s.stickers.slice(0, from) + EMPTY.slice(from, from + 9) + s.stickers.slice(from + 9) };
    }),
  load: (stickers) => set({ stickers }),
}));
