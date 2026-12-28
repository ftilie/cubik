import { useEffect } from "react";
import type { Base } from "@/features/cube/engine";
import { usePlaybackStore } from "./playback-store";
import { next, pause, play, previous, redo, turn, undo } from "./session";

/** Letters turn layers (with Shift for counterclockwise); space and arrows drive playback. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.defaultPrevented || event.altKey || target.closest("input, textarea, select, [role=dialog]")) return;
      const key = event.key.toLowerCase();
      if (event.metaKey || event.ctrlKey) {
        if (key !== "z") return;
        (event.shiftKey ? redo : undo)();
      } else if (/^[urfdlbmes]$/.test(key)) {
        const base = key.toUpperCase() as Base;
        turn(event.shiftKey ? `${base}'` : base);
      } else if (usePlaybackStore.getState().sequence) {
        if (key === " " && !target.closest("button, a")) (usePlaybackStore.getState().playing ? pause : play)();
        else if (key === "arrowright") next();
        else if (key === "arrowleft") previous();
        else return;
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
