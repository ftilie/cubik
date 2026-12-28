import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];
const schema = z.object({ speed: z.union([z.literal(0.5), z.literal(1), z.literal(2)]) });

export const usePreferences = create<{ speed: Speed; setSpeed(speed: Speed): void }>()(
  persist((set) => ({ speed: 1, setSpeed: (speed) => set({ speed }) }), {
    name: "cubik:preferences",
    skipHydration: true,
    partialize: ({ speed }) => ({ speed }),
    merge: (saved, current) => ({ ...current, ...schema.safeParse(saved).data }),
  }),
);
