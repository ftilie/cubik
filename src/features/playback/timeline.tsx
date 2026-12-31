"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SPEEDS, usePreferences, type Speed } from "@/lib/preferences";
import { usePlaybackStore, type Sequence } from "./playback-store";
import { next, pause, play, previous, seek } from "./session";

const Control = ({ label, children, ...props }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) => (
  <Tooltip title={label}>
    <span><IconButton aria-label={label} {...props}>{children}</IconButton></span>
  </Tooltip>
);

/**
 * The moves of the current scramble or solution, with playback controls. It slides in and out, so
 * the stage above it, and the cube with it, changes size smoothly.
 */
export function Timeline() {
  const live = usePlaybackStore();
  // On its way out it still shows what it did last.
  const [last, setLast] = useState(live);
  if (live.sequence && live !== last) setLast(live);
  const { sequence, index, playing } = live.sequence ? live : last;
  return (
    <Collapse in={live.sequence !== null} unmountOnExit inert={!live.sequence}>
      {sequence && <Bar sequence={sequence} index={index} playing={playing} />}
    </Collapse>
  );
}

function Bar({ sequence, index, playing }: { sequence: Sequence; index: number; playing: boolean }) {
  const { speed, setSpeed } = usePreferences();
  const strip = useRef<HTMLDivElement>(null);

  // Keep the current move in view, also when the strip changes width, such as when a phone is turned.
  useEffect(() => {
    const box = strip.current;
    if (!box) return;
    const center = (behavior: ScrollBehavior) => {
      const chip = box.children[Math.max(0, index - 1)] as HTMLElement | undefined;
      if (chip) box.scrollTo({ left: chip.offsetLeft - box.clientWidth / 2 + chip.clientWidth / 2, behavior });
    };
    center("smooth");
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      center("instant");
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [index, sequence]);

  const total = sequence.moves.length;
  const noun = sequence.kind === "scramble" ? "Scramble" : "Solution";

  return (
    <Box component="section" aria-label={noun} sx={{ borderTop: 1, borderColor: "divider", bgcolor: "background.paper", px: { xs: 3, md: 5 }, py: 3, display: "grid", gap: 2 }}>
      <LinearProgress variant="determinate" value={(index / total) * 100} aria-label={`${noun} progress`} />
      <Box ref={strip} sx={{ position: "relative", display: "flex", gap: 0.5, overflowX: "auto", scrollbarWidth: "none", mx: -1, p: 1 }}>
        {sequence.moves.map((move, i) => {
          const current = i === index - 1;
          return (
            <ButtonBase
              key={i}
              onClick={() => seek(i + 1)}
              aria-label={`Go to move ${i + 1}, ${move}`}
              aria-current={current ? "step" : undefined}
              sx={{
                fontFamily: "var(--font-mono)", fontSize: 14, fontWeight: 500, minWidth: 36, height: 32, flexShrink: 0, borderRadius: "6px",
                color: i < index ? "text.primary" : "text.disabled",
                "&:hover": { bgcolor: "action.hover" },
                ...(current && { bgcolor: "primary.main", color: "primary.contrastText", "&:hover": { bgcolor: "primary.main" } }),
              }}
            >
              {move}
            </ButtonBase>
          );
        })}
      </Box>
      {/* Stepping stays in the exact centre. On a phone it gets its own row, with nothing right below Play to hit by mistake. */}
      <Box
        sx={{
          display: "grid", alignItems: "center", rowGap: 3,
          gridTemplateColumns: { xs: "auto 1fr auto", md: "1fr auto 1fr" },
          gridTemplateAreas: { xs: '"steps steps steps" "restart count speed"', md: '"count steps options"' },
        }}
      >
        <Typography variant="body2" color="textSecondary" data-testid="progress" sx={{ gridArea: "count", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          {index} / {total}
        </Typography>
        <Box sx={{ gridArea: "steps", justifySelf: "center", display: "flex", gap: { xs: 3, md: 1 } }}>
          <Control label="Previous move" onClick={previous} disabled={index === 0}><ChevronLeft size={20} /></Control>
          <Tooltip title={playing ? "Pause (space)" : "Play (space)"}>
            <IconButton
              aria-label={playing ? "Pause" : index === total ? "Replay" : "Play"}
              onClick={playing ? pause : play}
              sx={{ bgcolor: "primary.main", color: "primary.contrastText", "&&": { width: { xs: 64, md: 48 } }, "&:hover": { bgcolor: "primary.main", opacity: 0.88 } }}
            >
              {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </IconButton>
          </Tooltip>
          <Control label="Next move" onClick={next} disabled={index === total}><ChevronRight size={20} /></Control>
        </Box>
        {/* One group on a wide screen. On a phone its two parts go to opposite corners. */}
        <Box sx={{ display: { xs: "contents", md: "flex" }, gridArea: { md: "options" }, justifySelf: "end", alignItems: "center", gap: 2 }}>
          {/* The margin lines the icon, rather than its touch area, up with the progress bar. */}
          <Box sx={{ gridArea: { xs: "restart", md: "auto" }, ml: { xs: -3, md: 0 } }}>
            <Control label="Back to start" onClick={() => seek(0)} disabled={index === 0}><RotateCcw size={17} /></Control>
          </Box>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={speed}
            onChange={(_, value: Speed | null) => value && setSpeed(value)}
            aria-label="Playback speed"
            sx={{ gridArea: { xs: "speed", md: "auto" }, "& .MuiToggleButton-root": { minWidth: { xs: 44, md: 0 }, px: { xs: 1.5, sm: 2.5 } } }}
          >
            {SPEEDS.map((s) => <ToggleButton key={s} value={s} aria-label={`${s} times speed`}>{s === 0.5 ? "½" : s}×</ToggleButton>)}
          </ToggleButtonGroup>
        </Box>
      </Box>
    </Box>
  );
}
