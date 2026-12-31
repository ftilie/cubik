"use client";

import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Rotate3d } from "lucide-react";
import { useEffect, useState } from "react";
import { CubeView } from "@/features/cube/components/cube-view";
import { useStageStore } from "@/features/cube/components/stage-store";
import { isSolved } from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { usePlaybackStore } from "./playback-store";
import { rest, turn as turnCube } from "./session";
import { useShortcuts } from "./use-shortcuts";

let onStage = 0;

/** The main cube, wired to the session. */
export function Stage() {
  const state = useCubeStore((s) => s.state);
  const turn = useCubeStore((s) => s.turn);
  const hint = usePlaybackStore((s) => (s.sequence?.kind === "solution" && !s.playing ? s.sequence.moves[s.index] : null));
  const finish = usePlaybackStore((s) => s.finish);
  const shownHint = useStageStore((s) => s.hint);
  const [focus, setFocus] = useState<{ face: "home" } | null>(null);
  useShortcuts();
  useEffect(() => {
    onStage++;
    return () => {
      onStage--;
      // Wait a moment: React remounts components once in development.
      setTimeout(() => { if (!onStage) rest(); });
    };
  }, []);
  return (
    <>
      <CubeView view="main" label={`3D cube, ${isSolved(state) ? "solved" : "scrambled"}`} state={state} turn={turn} onTurn={turnCube} hint={hint} focus={focus} celebrate={finish} zoom />
      {shownHint?.endsWith("2") && (
        <Typography
          variant="body2"
          sx={{ position: "absolute", top: { xs: 4, md: 20 }, left: { xs: 16, md: 20 }, px: 3, py: 1, borderRadius: 1, bgcolor: "background.paper", border: 1, borderColor: "divider", fontWeight: 500, whiteSpace: "nowrap", pointerEvents: "none" }}
        >
          Half turn (180°)
        </Typography>
      )}
      <Box sx={{ position: "absolute", top: { xs: 0, md: 16 }, right: 16 }}>
        <Tooltip title="Reset the view">
          <IconButton aria-label="Reset the view" onClick={() => setFocus({ face: "home" })}><Rotate3d size={19} /></IconButton>
        </Tooltip>
      </Box>
    </>
  );
}
