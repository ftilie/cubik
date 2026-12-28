"use client";

import Box from "@mui/material/Box";
import { COLOR_NAMES, FACELETS, type Face } from "../engine";
import { sticker } from "@/theme/tokens";

export const FACE_NAMES: Record<Face, string> = { U: "Top", R: "Right", F: "Front", D: "Bottom", L: "Left", B: "Back" };
const ORIGIN: Record<Face, [row: number, col: number]> = { U: [0, 3], L: [3, 0], F: [3, 3], R: [3, 6], B: [3, 9], D: [6, 3] };

interface Props {
  state: string;
  onSticker?: (facelet: number) => void;
  /** Stickers to outline because they look wrong. */
  flagged?: ReadonlySet<number>;
  maxWidth?: number;
}

/** The cube unfolded flat. Interactive when `onSticker` is given. */
export function CubeNet({ state, onSticker, flagged, maxWidth = 440 }: Props) {
  return (
    <Box
      role={onSticker ? "group" : "img"}
      aria-label="Unfolded cube"
      sx={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", width: "100%", maxWidth, aspectRatio: "12 / 9", mx: "auto" }}
    >
      {FACELETS.map(({ index, face }) => {
        const row = Math.floor((index % 9) / 3), col = index % 3;
        const color = state[index] as Face | "-";
        const center = index % 9 === 4;
        const editable = onSticker && !center;
        const name = `${FACE_NAMES[face]} face, row ${row + 1}, column ${col + 1}: ${color === "-" ? "empty" : COLOR_NAMES[color]}`;
        return (
          <Box
            key={index}
            component={editable ? "button" : "div"}
            type={editable ? "button" : undefined}
            aria-label={onSticker ? `${name}${center ? " (fixed centre)" : ""}` : undefined}
            onClick={editable ? () => onSticker(index) : undefined}
            sx={{
              gridRow: ORIGIN[face][0] + row + 1,
              gridColumn: ORIGIN[face][1] + col + 1,
              p: 0,
              m: "4%",
              ml: col === 0 ? "10%" : "4%",
              mt: row === 0 ? "10%" : "4%",
              border: "1px solid",
              borderColor: "rgba(0,0,0,0.18)",
              borderRadius: "18%",
              bgcolor: color === "-" ? "action.hover" : sticker[color],
              ...(color === "-" && { borderColor: "text.disabled", borderStyle: "dashed" }),
              ...(flagged?.has(index) && { outline: "2px solid", outlineColor: "error.main", outlineOffset: 1 }),
              ...(editable && {
                cursor: "pointer",
                transition: "transform 125ms",
                "&:hover": { transform: "scale(1.08)" },
                "&:focus-visible": { outline: "2px solid", outlineColor: "text.primary", outlineOffset: 2, zIndex: 1 },
              }),
              ...(center && onSticker && { display: "grid", placeItems: "center", "&::after": { content: '""', width: "24%", height: "24%", borderRadius: "50%", bgcolor: "rgba(0,0,0,0.35)" } }),
            }}
          />
        );
      })}
    </Box>
  );
}
