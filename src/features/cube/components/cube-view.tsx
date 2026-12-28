"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { CubeNet } from "./cube-net";
import type { CubeSceneProps } from "./cube-scene";
import { dock, useStageStore } from "./stage-store";

let supported: boolean | undefined;
function hasWebGL() {
  if (supported === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    supported = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return supported;
}
const never = () => () => {};

function useDock() {
  const webgl = useSyncExternalStore(never, hasWebGL, () => true);
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (webgl && slot.current ? dock(slot.current) : undefined), [webgl]);
  return { webgl, slot };
}

/** Where the cube will be on a page that is still loading, so it can already travel there. */
export function CubeDock() {
  const { slot } = useDock();
  return <Box aria-hidden sx={{ position: "absolute", inset: 0 }}><div ref={slot} /></Box>;
}

/** A place for the cube on a page, and what the cube should show while it is there. */
export function CubeView({ label, ...props }: CubeSceneProps & { label: string }) {
  const { webgl, slot } = useDock();
  const ready = useStageStore((s) => s.ready);

  useLayoutEffect(() => {
    if (webgl) useStageStore.setState({ props });
  });

  return (
    <Box role="img" aria-label={label} data-testid="cube" data-state={props.state} sx={{ position: "absolute", inset: 0 }}>
      {/* React must not manage this element's children: the cube is moved in and out by hand. */}
      <div ref={slot} />
      {webgl && !ready && <LoadingScreen fill label="Loading the 3D cube" />}
      {!webgl && (
        <Box sx={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", justifyItems: "center", gap: 4, p: 4 }}>
          <CubeNet state={props.state} onSticker={props.onSticker} />
          <Typography variant="caption" color="textSecondary">3D needs WebGL, which this browser has turned off. Everything else works.</Typography>
        </Box>
      )}
    </Box>
  );
}
