"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Camera, CircleCheck, Paintbrush, Shuffle } from "lucide-react";
import Link from "next/link";
import { LoadingScreen } from "@/components/loading-screen";
import { Notice } from "@/components/notice";
import { COLOR_NAMES, describe, invert, isSolved, type Face } from "@/features/cube/engine";
import { useCubeStore } from "@/features/cube/store/cube-store";
import { usePlaybackStore } from "./playback-store";
import { scramble, solve, useSolverStatus } from "./session";

const Title = ({ title, icon, children }: { title: string; icon?: React.ReactNode; children?: React.ReactNode }) => (
  <Box>
    <Typography variant="h2" component="h1" sx={{ display: "flex", alignItems: "center", gap: 2 }}>{title}{icon}</Typography>
    {children && <Typography variant="body2" color="textSecondary">{children}</Typography>}
  </Box>
);

const Sources = () => (
  <Box sx={{ display: "grid", gap: 2 }}>
    <Button component={Link} href="/scan" variant="contained" startIcon={<Camera size={16} />}>Scan my cube</Button>
    <Button component={Link} href="/editor" variant="outlined" startIcon={<Paintbrush size={16} />}>Paint it by hand</Button>
    <Button variant="outlined" startIcon={<Shuffle size={16} />} onClick={scramble}>Scramble this one</Button>
  </Box>
);

export function SolvePanel() {
  const state = useCubeStore((s) => s.state);
  const { sequence, index, playing } = usePlaybackStore();
  const { status, error } = useSolverStatus();

  if (status === "solving") {
    return (
      <>
        <Title title="Finding a solution">The first one can take a few seconds.</Title>
        <Box sx={{ position: "relative", height: 160 }}><LoadingScreen fill label="Solving" /></Box>
      </>
    );
  }

  if (sequence?.kind !== "solution") {
    if (isSolved(state)) return <><Title title="This cube is solved">Bring in a cube to get step-by-step instructions.</Title><Sources /></>;
    return (
      <>
        <Title title="Ready to solve">You’ll get at most 22 moves, one at a time.</Title>
        {error && <Notice tone="error">{error}</Notice>}
        <Button variant="contained" onClick={solve} disabled={status !== "idle"}>Find a solution</Button>
      </>
    );
  }

  const total = sequence.moves.length;
  if (index === total) {
    return (
      <>
        <Title title="Solved" icon={<Box component={CircleCheck} size={22} aria-hidden sx={{ color: "success.main" }} />}>{`Done in ${total} move${total === 1 ? "" : "s"}. Press replay to watch it again.`}</Title>
        <Sources />
      </>
    );
  }

  // While playing, describe the move on screen; while paused, the one to do next.
  const shown = playing ? Math.max(0, index - 1) : index;
  const move = sequence.moves[shown];
  // A solution never undoes its own last move, so this only happens after a wrong turn.
  const mistake = !playing && index > 0 && move === invert(sequence.moves[index - 1]);
  const color = (facelet: number) => COLOR_NAMES[sequence.states[0][facelet] as Face];

  return (
    <>
      <Box aria-live={playing ? "off" : "polite"} data-testid="instruction">
        <Typography variant="body2" color="textSecondary" component="h1">Move {shown + 1} of {total}</Typography>
        <Typography component="p" sx={{ fontFamily: "var(--font-mono)", fontSize: 64, lineHeight: 1.25, fontWeight: 500, letterSpacing: "-0.05em" }}>{move}</Typography>
        <Typography variant="h3" component="p">{describe(move)}</Typography>
        {mistake && <Typography variant="body2" color="textSecondary">That wasn’t the next move. This turn puts it back.</Typography>}
      </Box>
      <Box sx={{ borderTop: 1, borderColor: "divider", pt: 5, display: "grid", gap: 1 }}>
        <Typography variant="h4" component="h2">Holding your cube</Typography>
        <Typography variant="body2" color="textSecondary">
          Keep the {color(4)} centre on top and the {color(22)} centre facing you the whole time. Clockwise means clockwise when you look straight at that face.
        </Typography>
      </Box>
    </>
  );
}
