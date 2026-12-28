"use client";

import Box from "@mui/material/Box";
import { useColorScheme } from "@mui/material/styles";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { stageHost, useStageStore } from "./stage-store";

// Three.js is by far the largest dependency, so it loads after the page is usable.
const CubeScene = dynamic(() => import("./cube-scene"), { ssr: false });

const onReady = () => useStageStore.setState({ ready: true });

/** Renders the app's one 3D cube into the element that pages pass around. */
export function CubeStage() {
  const { props, ready } = useStageStore();
  const { mode, systemMode } = useColorScheme();
  if (!props) return null;
  const dark = (mode === "system" ? systemMode : mode) === "dark";
  return createPortal(
    <Box
      sx={{
        position: "absolute", inset: 0, opacity: ready ? 1 : 0, transform: ready ? "none" : "scale(0.94)",
        transition: "opacity 600ms, transform 900ms cubic-bezier(0.2, 0, 0, 1)",
      }}
    >
      <CubeScene {...props} dark={dark} onReady={onReady} />
    </Box>,
    stageHost(),
  );
}
