import type { Face } from "@/features/cube/engine";

/**
 * Design tokens. The neutrals, radii, durations and type scale follow the values of
 * Astryx's "neutral" theme: a monochrome accent, hairline borders and 14px body text,
 * which leaves the cube as the only saturated thing on screen.
 */
export const colors = {
  light: {
    body: "#f1f1f1", surface: "#ffffff", accent: "#1b1b1b", onAccent: "#ffffff",
    text: "#000000", textMuted: "#474747", textDisabled: "#767676",
    border: "rgba(0,0,0,0.08)", borderStrong: "#d4d4d4", hover: "rgba(0,0,0,0.05)",
    success: "#198100", error: "#c9303a", warning: "#836700",
  },
  dark: {
    body: "#1b1b1b", surface: "#262626", accent: "#f1f1f1", onAccent: "#111111",
    text: "#ffffff", textMuted: "#a6a6a6", textDisabled: "#8a8a8a",
    border: "rgba(255,255,255,0.10)", borderStrong: "#525252", hover: "rgba(255,255,255,0.06)",
    success: "#64af4c", error: "#ff705d", warning: "#e2b623",
  },
} as const;

export const sticker: Record<Face | "-", string> = {
  U: "#f5f5f7", R: "#cf1430", F: "#12a150", D: "#ffcc00", L: "#ff7110", B: "#0a5fe0", "-": "#5c5c5f",
};

export const radius = { inner: 6, element: 10, container: 12, full: 9999 } as const;
export const duration = { fast: 125, medium: 300, slow: 700 } as const;
export const easing = "cubic-bezier(0.2, 0, 0, 1)";
export const size = { control: 36, controlTouch: 44, sidebar: 216, panel: 344, header: 56, bottomNav: 60 } as const;
