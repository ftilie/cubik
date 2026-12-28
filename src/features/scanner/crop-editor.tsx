"use client";

import Box from "@mui/material/Box";
import { useRef } from "react";
import type { Crop } from "./recognize";
import type { Photo } from "./scanner-store";

interface Props {
  photo: Photo;
  crop: Crop;
  onChange: (crop: Crop) => void;
}

/** Lets the user line a 3x3 grid up with the cube, by dragging or with the keyboard. */
export function CropEditor({ photo, crop, onChange }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const { width, height } = photo.pixels;
  const aspect = width / height;

  const clamp = ({ x, y, size }: Crop): Crop => {
    const s = Math.min(Math.max(size, 0.12), 1, 1 / aspect);
    return { size: s, x: Math.min(Math.max(x, 0), 1 - s), y: Math.min(Math.max(y, 0), 1 - s * aspect) };
  };

  const drag = (mode: "move" | "resize") => (event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const box = frame.current!.getBoundingClientRect();
    const target = event.currentTarget;
    const from = { x: event.clientX, y: event.clientY };
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => {
      const dx = (e.clientX - from.x) / box.width;
      const dy = (e.clientY - from.y) / box.height;
      onChange(clamp(mode === "move" ? { ...crop, x: crop.x + dx, y: crop.y + dy } : { ...crop, size: Math.min(crop.size + Math.max(dx, dy / aspect), 1 - crop.x, (1 - crop.y) / aspect) }));
    };
    const end = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const change: Record<string, Partial<Crop>> = {
      ArrowLeft: { x: crop.x - 0.01 }, ArrowRight: { x: crop.x + 0.01 }, ArrowUp: { y: crop.y - 0.01 }, ArrowDown: { y: crop.y + 0.01 },
      "+": { size: crop.size + 0.01 }, "=": { size: crop.size + 0.01 }, "-": { size: crop.size - 0.01 },
    };
    if (!change[event.key]) return;
    event.preventDefault();
    onChange(clamp({ ...crop, ...change[event.key] }));
  };

  return (
    <Box
      ref={frame}
      sx={{
        position: "relative", mx: "auto", overflow: "hidden", borderRadius: 1, aspectRatio: String(aspect), width: "100%",
        maxWidth: `calc(46svh * ${aspect})`, backgroundImage: `url(${photo.url})`, backgroundSize: "100% 100%",
      }}
    >
      <Box
        role="group"
        tabIndex={0}
        aria-label="Sticker grid. Arrow keys move it, plus and minus resize it."
        onPointerDown={drag("move")}
        onKeyDown={onKeyDown}
        sx={{
          position: "absolute", left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.size * 100}%`, aspectRatio: "1",
          cursor: "move", touchAction: "none", border: "2px solid #fff", borderRadius: "6px", boxShadow: "0 0 0 9999px rgba(0,0,0,0.5)",
          display: "grid", gridTemplateColumns: "repeat(3, 1fr)", "&:focus-visible": { outline: "3px solid #3b8cff" },
        }}
      >
        {Array.from({ length: 9 }, (_, i) => (
          <Box key={i} sx={{ borderRight: i % 3 < 2 ? "1px solid rgba(255,255,255,.8)" : 0, borderBottom: i < 6 ? "1px solid rgba(255,255,255,.8)" : 0 }} />
        ))}
        <Box
          onPointerDown={drag("resize")}
          sx={{
            position: "absolute", right: -16, bottom: -16, width: 44, height: 44, cursor: "nwse-resize", touchAction: "none",
            "&::after": { content: '""', position: "absolute", inset: 13, borderRadius: "50%", bgcolor: "#fff", border: "2px solid #1b1b1b" },
          }}
        />
      </Box>
    </Box>
  );
}
