"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { COLOR_NAMES, type Face } from "@/features/cube/engine";
import { sticker } from "@/theme/tokens";
import { classify, costs, type Lab } from "./color";
import { GUIDE, MAX_MIXED, refusal } from "./guide";
import { recognizer, type Crop, type Puzzle } from "./recognize";
import { isComplete, SCAN_ORDER, toCapture, useScannerStore, type Photo } from "./scanner-store";

/** The guide's side, as a share of the shorter side of the view. */
const GUIDE_SIZE = 0.66;
/** How much of the picture around the guide is searched, relative to the guide. */
const MARGIN = 1.5;
const EVERY_MS = 120;
/** The cube must be still for this many looks in a row. */
const STEADY = 5;

interface Look {
  puzzle: Puzzle;
  /** The grid that was found, relative to the guide. */
  grid: Crop | null;
  colors: Face[];
  /** The side that seems to be facing the camera. */
  side: Face | null;
}

const NOTHING: Look = { puzzle: "unknown", grid: null, colors: [], side: null };

function cameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") return "Cubik isn’t allowed to use the camera. Allow it in your browser’s settings for this site, or upload photos instead.";
  if (name === "NotFoundError") return "No camera was found. You can upload photos instead.";
  if (name === "NotReadableError") return "Another app is using the camera. Close it and try again, or upload photos instead.";
  return "The camera couldn’t be started. You can upload photos instead.";
}

/** Cuts out the area around the guide. Always unmirrored, whatever the preview shows. */
function grab(video: HTMLVideoElement, canvas: HTMLCanvasElement, longest: number) {
  const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = video;
  if (!vw || !vh || !cw || !ch) return null;
  // The preview covers its box, so part of the picture may be cut off.
  const guide = (Math.min(cw, ch) * GUIDE_SIZE) / Math.max(cw / vw, ch / vh);
  const w = Math.min(vw, guide * MARGIN), h = Math.min(vh, guide * MARGIN);
  const scale = Math.min(1, longest / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  const near: Crop = { x: (1 - guide / w) / 2, y: (1 - guide / h) / 2, size: guide / w };
  return { pixels: { data, width, height }, near };
}

/** Whether a centre could be this side. A little slack allows for warm or cool light. */
const couldBe = (lab: Lab, face: Face) => {
  const cost = costs(lab);
  return cost[face] <= cost[classify(lab)] + 0.4;
};

/** Point the camera at each side in turn. Sides are captured by themselves once they are steady. */
export function LiveScanner({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { captures, active, setActive, save } = useScannerStore();
  const video = useRef<HTMLVideoElement>(null);
  const [canvas] = useState(() => document.createElement("canvas"));
  const [running, setRunning] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [look, setLook] = useState(NOTHING);
  const [problem, setProblem] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [trusted, setTrusted] = useState(false);
  const [flash, setFlash] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let closed = false;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("The camera needs a secure (https) page.");
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        // The dialog may have been closed while the browser was asking for permission.
        if (closed || !video.current) return stream.getTracks().forEach((t) => t.stop());
        const [track] = stream.getVideoTracks();
        track.onended = () => setProblem("The camera was turned off. Try again, or upload photos instead.");
        // People expect a camera that faces them to behave like a mirror.
        setMirrored(track.getSettings().facingMode !== "environment");
        video.current.srcObject = stream;
        await video.current.play();
        setRunning(true);
      } catch (error) {
        if (!closed) setProblem(cameraError(error));
      }
    };
    void start();
    return () => {
      closed = true;
      stream?.getTracks().forEach((t) => t.stop());
      setRunning(false);
    };
  }, [attempt]);

  /** Takes the current picture as the active side, unless it clearly isn't a 3×3. */
  const capture = (byHand: boolean) => {
    const shot = video.current && grab(video.current, canvas, 480);
    if (!shot) return;
    const photo: Photo = { pixels: shot.pixels, url: canvas.toDataURL("image/jpeg", 0.85) };
    // Following the cube live is a quick check. Look at the picture we keep more carefully.
    const tracked = recognizer.track(shot.pixels, shot.near);
    const reason = trusted ? null : refusal(tracked.puzzle === "larger" ? "larger" : recognizer.locate(shot.pixels).puzzle);
    if (reason) return setRefused(reason);
    if (recognizer.mixedCells(shot.pixels, tracked.crop) > MAX_MIXED) {
      if (byHand) setRefused("Nine separate stickers weren’t visible. Fill the frame with one side of a 3×3 cube and try again.");
      return;
    }
    setRefused(null);
    setFlash((n) => n + 1);
    setLook(NOTHING);
    navigator.vibrate?.(40);
    save(active, toCapture(photo, tracked.crop, true));
    if (isComplete(useScannerStore.getState().captures)) onDone();
  };
  const captureRef = useRef(capture);
  useEffect(() => { captureRef.current = capture; });

  useEffect(() => {
    if (!running || refused) return;
    let last: { crop: Crop; colors: string } | null = null;
    let steady = 0, oversized = 0, timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      timer = setTimeout(tick, EVERY_MS);
      const shot = video.current && !document.hidden && grab(video.current, canvas, 360);
      if (!shot) return;
      const { crop, puzzle } = recognizer.track(shot.pixels, shot.near);
      oversized = puzzle === "larger" && !trusted ? oversized + 1 : 0;
      if (oversized >= STEADY) return setRefused(refusal("larger"));
      if (puzzle === "unknown" || oversized) {
        steady = 0;
        last = null;
        return setLook(NOTHING);
      }
      const samples = recognizer.sample(shot.pixels, crop);
      const colors = samples.map(classify);
      const right = couldBe(samples[4], active);
      const { near } = shot;
      const ratio = shot.pixels.width / shot.pixels.height;
      setLook({
        puzzle, colors, side: right ? active : colors[4],
        grid: { x: (crop.x - near.x) / near.size, y: (crop.y - near.y) / (near.size * ratio), size: crop.size / near.size },
      });
      const still = last !== null
        && Math.abs(crop.x - last.crop.x) + Math.abs(crop.y - last.crop.y) + Math.abs(crop.size - last.crop.size) < crop.size * 0.08
        && colors.filter((c, i) => c === last!.colors[i]).length >= 8;
      steady = right && still ? steady + 1 : 0;
      last = { crop, colors: colors.join("") };
      if (steady >= STEADY) {
        steady = 0;
        captureRef.current(false);
      }
    };
    // A short pause gives the user time to start turning the cube.
    timer = setTimeout(tick, 500);
    return () => clearTimeout(timer);
  }, [running, refused, trusted, active, canvas]);

  const status = !running ? "Starting the camera…"
    : !look.side ? "Fit one side of the cube inside the frame."
    : look.side !== active ? `That’s the ${COLOR_NAMES[look.side]} side. Show the ${COLOR_NAMES[active]} one.`
    : "Hold still…";
  const good = look.side === active;

  return (
    <Dialog
      open fullScreen onClose={onClose} aria-labelledby="live-title"
      slotProps={{ paper: { sx: { bgcolor: "#000", color: "#fff", backgroundImage: "none", display: "grid", gridTemplateRows: "auto minmax(0, 1fr) auto" } } }}
    >
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 3, p: 4, pt: "calc(16px + env(safe-area-inset-top))" }}>
        <Box sx={{ flex: 1, minWidth: 0, minHeight: 84 }} aria-live="polite">
          <Typography id="live-title" variant="h3" component="h2">Show the {COLOR_NAMES[active]} side</Typography>
          <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.72)", maxWidth: 520 }}>{GUIDE[active]}</Typography>
        </Box>
        <IconButton aria-label="Close the camera" onClick={onClose} sx={{ color: "#fff" }}><X size={20} /></IconButton>
      </Box>

      <Box sx={{ display: "grid", placeItems: "center", minHeight: 0, containerType: "size" }}>
      {/* No wider than a camera picture, or a wide window would cut off its top and bottom. */}
      <Box sx={{ position: "relative", overflow: "hidden", width: "min(100cqw, 150cqh)", height: "100cqh", borderRadius: { md: "12px" }, containerType: "size" }}>
        <Box sx={{ position: "absolute", inset: 0, transform: mirrored ? "scaleX(-1)" : "none" }}>
          <Box component="video" ref={video} muted playsInline aria-label="Camera preview" sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          <Box
            aria-hidden
            sx={{
              position: "absolute", inset: 0, m: "auto", width: `${GUIDE_SIZE * 100}cqmin`, height: `${GUIDE_SIZE * 100}cqmin`, borderRadius: "18px",
              border: "3px solid", borderColor: good ? "#64d07a" : "rgba(255,255,255,0.85)", boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)", transition: "border-color 150ms",
            }}
          >
            {look.grid && (
              <Box sx={{ position: "absolute", left: `${look.grid.x * 100}%`, top: `${look.grid.y * 100}%`, width: `${look.grid.size * 100}%`, aspectRatio: "1", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", placeItems: "center" }}>
                {look.colors.map((color, i) => (
                  <Box key={i} sx={{ width: "34%", aspectRatio: "1", borderRadius: "50%", bgcolor: sticker[color], border: "2px solid #fff", boxShadow: "0 1px 4px rgba(0,0,0,0.5)" }} />
                ))}
              </Box>
            )}
          </Box>
        </Box>
        {flash > 0 && (
          <Box key={flash} aria-hidden sx={{ position: "absolute", inset: 0, bgcolor: "#fff", opacity: 0, pointerEvents: "none", "@keyframes cubik-flash": { from: { opacity: 0.7 } }, animation: "cubik-flash 320ms ease-out" }} />
        )}
        {(problem || refused) && (
          <Box role="alert" sx={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", justifyItems: "center", gap: 4, p: 6, textAlign: "center", bgcolor: "rgba(0,0,0,0.82)" }}>
            <Typography sx={{ maxWidth: 380 }}>{problem ?? refused}</Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 2 }}>
              <LightButton onClick={() => { setProblem(null); setRefused(null); if (problem) setAttempt((n) => n + 1); }}>Try again</LightButton>
              {problem ? <LightButton onClick={onClose}>Upload photos</LightButton>
                : <LightButton onClick={() => { setTrusted(true); setRefused(null); }}>My cube is a 3×3</LightButton>}
            </Box>
          </Box>
        )}
      </Box>
      </Box>

      <Box sx={{ display: "grid", justifyItems: "center", gap: 3, p: 4, pb: "calc(16px + env(safe-area-inset-bottom))" }}>
        <Typography role="status" variant="body2" sx={{ fontWeight: 500, minHeight: 20, textAlign: "center" }}>{problem || refused ? "" : status}</Typography>
        <ButtonBase
          aria-label={`Capture the ${COLOR_NAMES[active]} side now`} disabled={!running || Boolean(problem || refused)} onClick={() => capture(true)}
          sx={{ width: 64, height: 64, borderRadius: "50%", border: "3px solid #fff", p: "4px", "&.Mui-disabled": { opacity: 0.4 }, "&:active > span": { transform: "scale(0.92)" } }}
        >
          <Box component="span" sx={{ width: "100%", height: "100%", borderRadius: "50%", bgcolor: "#fff", transition: "transform 100ms" }} />
        </ButtonBase>
        <Box role="group" aria-label="Sides" sx={{ display: "flex", gap: 1 }}>
          {SCAN_ORDER.map((face) => (
            <ButtonBase
              key={face} aria-pressed={face === active} onClick={() => setActive(face)}
              aria-label={`${COLOR_NAMES[face]} side, ${captures[face] ? "scanned" : "not scanned yet"}`}
              sx={{ width: 44, height: 44, borderRadius: "10px", border: "2px solid", borderColor: face === active ? "#fff" : "transparent" }}
            >
              <Box sx={{ width: 26, height: 26, borderRadius: "6px", bgcolor: sticker[face], opacity: captures[face] || face === active ? 1 : 0.4, color: face === "U" || face === "D" ? "#111" : "#fff", display: "grid", placeItems: "center" }}>
                {captures[face] && <Check size={16} strokeWidth={3} aria-hidden />}
              </Box>
            </ButtonBase>
          ))}
        </Box>
      </Box>
    </Dialog>
  );
}

const LightButton = (props: { onClick: () => void; children: React.ReactNode }) => (
  <Button {...props} variant="outlined" sx={{ color: "#fff", borderColor: "rgba(255,255,255,0.5)", "&:hover": { borderColor: "#fff", bgcolor: "rgba(255,255,255,0.1)" } }} />
);
