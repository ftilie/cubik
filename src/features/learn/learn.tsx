"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Play } from "lucide-react";
import Link from "next/link";
import { Actions } from "@/components/actions";
import { ArticleLayout } from "@/components/article-layout";
import { CubeView } from "@/features/cube/components/cube-view";
import { applyMove, applyMoves, describe, invertAll, parseMoves, SOLVED, type Move } from "@/features/cube/engine";
import { LESSONS, type Algorithm } from "./lessons";
import { useDemo } from "./use-demo";

const NOTATION: Move[] = ["R", "L", "U", "D", "F", "B", "R'", "R2", "M", "E", "S"];
const YELLOW_UP = applyMove(SOLVED, "z2");

const PIECES = [
  ["6 centres", "One sticker each. They never move relative to each other, so a face’s centre tells you what colour that face will be."],
  ["12 edges", "Two stickers each. An edge always stays an edge."],
  ["8 corners", "Three stickers each. A corner always stays a corner."],
];

export function Learn() {
  const demo = useDemo();

  const show = (id: string, { moves }: Algorithm, start: string) => {
    const parsed = parseMoves(moves);
    demo.play(id, applyMoves(start, invertAll(parsed)), parsed);
  };

  return (
    <ArticleLayout stage={<CubeView view="learn" label="Demonstration cube" state={demo.state} turn={demo.turn} onTurn={(m) => { demo.stop(); demo.step(m); }} />}>
        <Box>
          <Typography variant="h1" sx={{ mb: 3 }}>Learn the cube</Typography>
          <Typography color="textSecondary">Read the notation, then solve it yourself with the beginner’s method. Press anything here to see it on the cube.</Typography>
        </Box>

        <Box component="section">
          <Typography variant="h2">Three kinds of piece</Typography>
          <Box component="dl" sx={{ display: "grid", gap: 3, mt: 3, mb: 0 }}>
            {PIECES.map(([name, text]) => (
              <Box key={name} sx={{ display: "grid", gridTemplateColumns: "88px 1fr", gap: 4 }}>
                <Typography component="dt" variant="h4">{name}</Typography>
                <Typography component="dd" variant="body2" color="textSecondary" sx={{ m: 0 }}>{text}</Typography>
              </Box>
            ))}
          </Box>
        </Box>

        <Box component="section">
          <Typography variant="h2">Reading moves</Typography>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 4 }}>
            A letter names a face and means a quarter turn clockwise, as seen looking straight at that face. An apostrophe means counterclockwise. A 2 means a half turn.
          </Typography>
          <Box sx={{ display: "grid", gap: 0.5, mx: -2 }}>
            {NOTATION.map((move) => (
              <ButtonBase
                key={move}
                onClick={() => { demo.stop(); demo.step(move, 420); }}
                sx={{ display: "grid", gridTemplateColumns: "48px 1fr", textAlign: "left", px: 2, minHeight: 40, borderRadius: 1, "&:hover": { bgcolor: "action.hover" } }}
              >
                <Box component="span" sx={{ fontFamily: "var(--font-mono)", fontWeight: 600, fontSize: 15 }}>{move}</Box>
                <Typography variant="body2" color="textSecondary" component="span">{describe(move)}</Typography>
              </ButtonBase>
            ))}
          </Box>
        </Box>

        <Box component="section">
          <Typography variant="h2">Solve it in seven steps</Typography>
          <Typography variant="body2" color="textSecondary">
            This method takes more moves than Cubik’s solver, but you can remember it. After step 1, turn the cube over so yellow is on top.
          </Typography>
          <Box component="ol" sx={{ listStyle: "none", p: 0, m: 0, mt: 4 }}>
            {LESSONS.map((lesson, i) => (
              <Box component="li" key={lesson.id} sx={{ display: "grid", gridTemplateColumns: "28px 1fr", gap: 2, py: 6, borderTop: 1, borderColor: "divider" }}>
                <Typography variant="h3" component="span" color="textSecondary">{i + 1}</Typography>
                <Box sx={{ display: "grid", gap: 3 }}>
                  <Typography variant="h3">{lesson.title}</Typography>
                  <Typography variant="body2" color="textSecondary">{lesson.body}</Typography>
                  {lesson.algorithms.map((algorithm) => {
                    const id = `${lesson.id}:${algorithm.name}`;
                    return (
                      <Box key={id} sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "1fr auto" }, alignItems: "center", gap: 3 }}>
                        <Box>
                          <Typography variant="caption" color="textSecondary" component="p">{algorithm.name}</Typography>
                          <Typography sx={{ fontFamily: "var(--font-mono)", fontSize: 16, fontWeight: 500 }}>{algorithm.moves}</Typography>
                        </Box>
                        <Button
                          variant="outlined" startIcon={<Play size={14} />} aria-label={`Show ${algorithm.name.toLowerCase()}`}
                          onClick={() => show(id, algorithm, i === 0 ? SOLVED : YELLOW_UP)}
                        >
                          {demo.playing === id ? "Restart" : "Show me"}
                        </Button>
                      </Box>
                    );
                  })}
                </Box>
              </Box>
            ))}
          </Box>
          <Box sx={{ borderTop: 1, borderColor: "divider", pt: 6 }}><Actions>
            <Button component={Link} href="/studio" variant="contained">Practise in the Studio</Button>
            <Button component={Link} href="/scan" variant="outlined">Scan a cube I’m stuck on</Button>
          </Actions></Box>
        </Box>
    </ArticleLayout>
  );
}
