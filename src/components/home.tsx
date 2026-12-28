"use client";

import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Camera, Shuffle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Actions } from "@/components/actions";
import { HomeLayout } from "@/components/home-layout";
import { CubeView } from "@/features/cube/components/cube-view";
import { applyMoves, invertAll, parseMoves, SOLVED } from "@/features/cube/engine";
import { useDemo } from "@/features/learn/use-demo";
import { scramble } from "@/features/playback/session";
import { visibleTimeout } from "@/lib/visible-timeout";

const LOOP = parseMoves("R U F' L D2 B R' U2 F L'");
const START = applyMoves(SOLVED, invertAll(LOOP));

export function Home() {
  const router = useRouter();
  const demo = useDemo(START);
  const { play, playing } = demo;

  // Keep solving and unsolving. Dragging spins the whole cube; turning layers is for the Studio.
  useEffect(() => {
    if (playing) return;
    return visibleTimeout(() => play("loop", START, [...LOOP, ...invertAll(LOOP)]), 900);
  }, [playing, play]);

  return (
    <HomeLayout stage={<CubeView view="home" label="Interactive 3D Rubik's Cube" state={demo.state} turn={demo.turn} autoRotate />}>
      <Typography variant="h1">Scramble. Explore. Solve.</Typography>
      <Typography color="textSecondary" sx={{ maxWidth: 420 }}>
        Photograph your Rubik’s Cube and follow the solution one turn at a time, in 22 moves or fewer.
      </Typography>
      <Actions>
        <Button component={Link} href="/scan" variant="contained" size="large" startIcon={<Camera size={17} />}>Solve my cube</Button>
        <Button variant="outlined" size="large" startIcon={<Shuffle size={17} />} onClick={() => { void scramble(); router.push("/studio"); }}>Scramble one</Button>
      </Actions>
    </HomeLayout>
  );
}
