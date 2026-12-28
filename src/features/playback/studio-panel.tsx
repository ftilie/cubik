"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Redo2, RotateCcw, Shuffle, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Notice } from "@/components/notice";
import { CubeNet } from "@/features/cube/components/cube-net";
import { describe, isSolved, type Base, type Move } from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { usePlaybackStore } from "./playback-store";
import { redo, reset, scramble, solve, turn, undo, useSolverStatus } from "./session";

const PAD: Base[] = ["U", "D", "L", "R", "F", "B"];

export function StudioPanel() {
  const router = useRouter();
  const state = useCubeStore((s) => s.state);
  const canUndo = useCubeStore((s) => s.past.length > 0);
  const canRedo = useCubeStore((s) => s.future.length > 0);
  const hasSequence = usePlaybackStore((s) => s.sequence !== null);
  const { status, error } = useSolverStatus();
  const solved = isSolved(state);

  return (
    <>
      <Box>
        <Typography variant="h2" component="h1">Studio</Typography>
        <Typography variant="body2" color="textSecondary">Drag a sticker to turn its layer. Drag the background to look around.</Typography>
      </Box>

      <Box sx={{ display: "grid", gap: 2 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
          <Button variant="outlined" startIcon={<Shuffle size={16} />} onClick={scramble} loading={status === "scrambling"} loadingPosition="start">Scramble</Button>
          <Button variant="contained" disabled={solved} onClick={() => { void solve(); router.push("/solve"); }}>Solve</Button>
        </Box>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2 }}>
          <Button variant="outlined" startIcon={<Undo2 size={16} />} onClick={undo} disabled={!canUndo && !hasSequence}>Undo</Button>
          <Button variant="outlined" startIcon={<Redo2 size={16} />} onClick={redo} disabled={!canRedo}>Redo</Button>
          <Button variant="outlined" startIcon={<RotateCcw size={16} />} onClick={reset} disabled={solved}>Reset</Button>
        </Box>
        {error && <Notice tone="error">{error}</Notice>}
      </Box>

      <Box component="section" aria-labelledby="turns">
        <Typography id="turns" variant="h4" component="h2" sx={{ mb: 2 }}>Turns</Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 1 }}>
          {(["", "'", "2"] as const).flatMap((suffix) => PAD.map((base) => {
            const move: Move = `${base}${suffix}`;
            return (
              <ButtonBase
                key={move}
                aria-label={describe(move)}
                onClick={() => turn(move)}
                sx={{
                  height: { xs: 44, md: 34 }, borderRadius: "6px", bgcolor: "action.hover", fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 500,
                  transition: "background-color 125ms", "&:hover": { bgcolor: "divider" }, "&:active": { bgcolor: "primary.main", color: "primary.contrastText" },
                }}
              >
                {move}
              </ButtonBase>
            );
          }))}
        </Box>
        <Typography variant="caption" color="textSecondary" component="p" sx={{ mt: 2, display: { xs: "none", md: "block" } }}>
          Or press U D L R F B on your keyboard, with Shift for counterclockwise.
        </Typography>
      </Box>

      <Box component="section" aria-labelledby="state">
        <Box sx={{ display: "flex", justifyContent: "space-between", mb: 3 }}>
          <Typography id="state" variant="h4" component="h2">Unfolded</Typography>
          <Typography variant="body2" data-testid="status" sx={{ color: solved ? "success.main" : "text.secondary" }}>{solved ? "Solved" : "Unsolved"}</Typography>
        </Box>
        <CubeNet state={state} maxWidth={300} />
      </Box>
    </>
  );
}
