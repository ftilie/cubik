"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { COLOR_NAMES, FACES, type Face } from "@/features/cube/engine";
import { sticker } from "@/theme/tokens";

interface Props {
  value: Face;
  onChange: (color: Face) => void;
  /** How many of each colour are in use, out of nine. */
  counts?: Record<Face, number>;
}

export function Palette({ value, onChange, counts }: Props) {
  return (
    <Box role="radiogroup" aria-label="Colour" sx={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 2 }}>
      {FACES.map((color) => {
        const selected = color === value;
        return (
          <ButtonBase
            key={color}
            role="radio"
            aria-checked={selected}
            aria-label={counts ? `${COLOR_NAMES[color]}, ${counts[color]} of 9` : COLOR_NAMES[color]}
            onClick={() => onChange(color)}
            sx={{ flexDirection: "column", gap: 1, borderRadius: 1, fontSize: 12, fontVariantNumeric: "tabular-nums", color: counts && counts[color] > 9 ? "error.main" : "text.secondary" }}
          >
            <Box
              sx={{
                width: "100%", maxWidth: 48, aspectRatio: "1", borderRadius: 1, bgcolor: sticker[color], border: "1px solid rgba(0,0,0,0.18)",
                outline: "2px solid", outlineOffset: 2, outlineColor: "transparent", transition: "outline-color 125ms",
                ...(selected && { outlineColor: (t) => t.vars!.palette.text.primary }),
              }}
            />
            {counts && <span>{counts[color]}/9</span>}
          </ButtonBase>
        );
      })}
    </Box>
  );
}
