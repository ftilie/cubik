"use client";

import { useEffect } from "react";
import { HomeIntro } from "@/components/home-intro";
import { HomeLayout } from "@/components/home-layout";
import { CubeView } from "@/features/cube/components/cube-view";
import { applyMoves, invertAll, parseMoves, SOLVED } from "@/features/cube/engine";
import { useDemo } from "@/features/learn/use-demo";
import { visibleTimeout } from "@/lib/visible-timeout";

const LOOP = parseMoves("R U F' L D2 B R' U2 F L'");
const START = applyMoves(SOLVED, invertAll(LOOP));

export function Home() {
  const demo = useDemo(START);
  const { play, playing } = demo;

  // Keep solving and unsolving. Dragging spins the whole cube; turning layers is for the Studio.
  useEffect(() => {
    if (playing) return;
    return visibleTimeout(() => play("loop", START, [...LOOP, ...invertAll(LOOP)]), 900);
  }, [playing, play]);

  return (
    <HomeLayout stage={<CubeView view="home" label="Interactive 3D Rubik's Cube" state={demo.state} turn={demo.turn} autoRotate />}>
      <HomeIntro />
    </HomeLayout>
  );
}
