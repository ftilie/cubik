"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useMemo, useState } from "react";
import { Notice } from "@/components/notice";
import { COLOR_NAMES, type Face } from "@/features/cube/engine";
import { Palette } from "@/features/editor/palette";
import { sticker } from "@/theme/tokens";
import { classify } from "./color";
import { CropEditor } from "./crop-editor";
import { MAX_MIXED } from "./guide";
import { recognizer } from "./recognize";
import type { Capture } from "./scanner-store";

interface Props {
  face: Face;
  initial: Capture;
  onSave: (capture: Capture) => void;
  onClose: () => void;
}

export const readColors = (face: Face, { samples, fixed }: Pick<Capture, "samples" | "fixed">): Face[] =>
  samples.map((lab, i) => (i === 4 ? face : (fixed[i] ?? classify(lab))));

/** Check the grid and the colours it found before accepting a photo. */
export function CaptureDialog({ face, initial, onSave, onClose }: Props) {
  const [capture, setCapture] = useState(initial);
  const [brush, setBrush] = useState<Face>("U");
  const small = useMediaQuery("(max-width: 600px)");
  const colors = readColors(face, capture);
  const { pixels } = capture.photo;
  const misplaced = useMemo(() => recognizer.mixedCells(pixels, capture.crop) > MAX_MIXED, [pixels, capture.crop]);
  const center = classify(capture.samples[4]);
  // Red and orange centres are too easily confused in warm light to raise the alarm.
  const wrongSide = center !== face && !("RL".includes(center) && "RL".includes(face));

  return (
    <Dialog open onClose={onClose} fullScreen={small} maxWidth="xs" fullWidth aria-labelledby="capture-title">
      <DialogTitle id="capture-title" variant="h3">Check the {COLOR_NAMES[face]}-centre face</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 4, alignContent: "start" }}>
        <Typography variant="body2" color="textSecondary">
          {capture.confident
            ? "Make sure the grid sits on the nine stickers. Drag to move it, or pull the corner to resize."
            : "The cube was hard to find in this photo. Drag the grid over the nine stickers, and pull the corner to resize."}
        </Typography>
        <CropEditor
          photo={capture.photo}
          crop={capture.crop}
          onChange={(crop) => setCapture((c) => ({ ...c, crop, samples: recognizer.sample(c.photo.pixels, crop) }))}
        />
        {misplaced ? (
          <Notice tone="error">Each square should cover a single sticker. If your puzzle doesn’t have three rows of three, Cubik can’t solve it.</Notice>
        ) : wrongSide && (
          <Notice tone="info">The centre looks {COLOR_NAMES[center]}. Check that this is the {COLOR_NAMES[face]} side.</Notice>
        )}
        <Box sx={{ display: "grid", gridTemplateColumns: "104px 1fr", gap: 5, alignItems: "center" }}>
          <Box role="group" aria-label="Colours found" sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1 }}>
            {colors.map((color, i) => (
              <ButtonBase
                key={i}
                disabled={i === 4}
                aria-label={`Sticker ${i + 1}: ${COLOR_NAMES[color]}`}
                onClick={() => setCapture((c) => ({ ...c, fixed: c.fixed.map((f, j) => (j === i ? brush : f)) }))}
                sx={{ aspectRatio: "1", borderRadius: "6px", bgcolor: sticker[color], border: "1px solid rgba(0,0,0,0.18)" }}
              />
            ))}
          </Box>
          <Box sx={{ display: "grid", gap: 2 }}>
            <Typography variant="caption" color="textSecondary">Wrong colour? Pick the right one, then tap the sticker.</Typography>
            <Palette value={brush} onChange={setBrush} />
          </Box>
        </Box>
      </DialogContent>
      <DialogActions disableSpacing sx={{ p: 5, pt: 2, gap: 2, "& > *": { flex: { xs: 1, sm: "none" } } }}>
        <Button variant="outlined" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={misplaced} onClick={() => onSave({ ...capture, confident: true })}>Use this face</Button>
      </DialogActions>
    </Dialog>
  );
}
