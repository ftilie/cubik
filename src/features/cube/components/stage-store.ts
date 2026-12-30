import { create } from "zustand";
import type { Move } from "../engine";
import type { CubeSceneProps } from "./cube-scene";

/**
 * There is one 3D cube for the whole app. Pages don't render it; they offer a place for it
 * and say what it should show. Its element moves between those places, so the cube can
 * travel from page to page instead of being rebuilt.
 */
export const useStageStore = create<{
  props: CubeSceneProps | null;
  ready: boolean;
  /** The move the arrow shows. It changes only once the cube has stopped turning. */
  hint: Move | null;
}>()(() => ({ props: null, ready: false, hint: null }));

export const FLIGHT_MS = 560;
export const FLIGHT_EASING = "cubic-bezier(0.3, 0, 0.1, 1)";

let host: HTMLDivElement | undefined;
export function stageHost(): HTMLDivElement {
  if (!host) {
    host = document.createElement("div");
    host.style.cssText = "position:absolute;inset:0";
  }
  return host;
}

let redraw: (width: number, height: number) => void = () => {};
/** The scene registers a way to resize and draw at once, so the move never shows a stale or blank frame. */
export const onRedraw = (draw: typeof redraw) => { redraw = draw; };

let departure: DOMRect | null = null;
let docked = false;
let flight: { animation: Animation; to: DOMRect; endsAt: number } | null = null;

/** Page content waits for this to clear before it fades in. See `fillIn`. */
const setFlying = (flying: boolean) => {
  if (flying) document.documentElement.dataset.cube = "flying";
  else delete document.documentElement.dataset.cube;
};

function land() {
  const landed = flight;
  flight = null;
  landed?.animation.cancel();
  setFlying(false);
  stageHost().style.zIndex = "";
  stageHost().style.pointerEvents = "";
}

const samePlace = (a: DOMRect, b: DOMRect) =>
  Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < 4;

/** Puts the cube in a new place and flies it there from wherever it was on screen. */
export function dock(slot: HTMLElement): () => void {
  const element = stageHost();
  docked = true;
  element.style.cssText = `position:absolute;inset:0;${flight ? "z-index:2;pointer-events:none" : ""}`;
  slot.prepend(element);
  if (element.offsetWidth && element.offsetHeight) redraw(element.offsetWidth, element.offsetHeight);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (departure && !still) setFlying(true);
  // Wait until the router has settled the scroll position. This still runs before the next paint.
  const frame = requestAnimationFrame(() => {
    const from = departure;
    departure = null;
    // Measured without the flight's own transform.
    const to = element.offsetParent?.getBoundingClientRect();
    if (!from || still || !to?.width || !to.height) return land();
    // The page replaced its loading state while the cube was on its way to this very spot.
    if (flight && samePlace(flight.to, to)) return;
    // The cube is sized by the shorter side of its area, so scale by that to keep it in proportion.
    const scale = Math.min(from.width, from.height) / Math.min(to.width, to.height);
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    if (Math.abs(x) + Math.abs(y) < 1 && Math.abs(scale - 1) < 0.01) return land();
    const duration = flight ? Math.max(240, flight.endsAt - performance.now()) : FLIGHT_MS;
    flight?.animation.cancel();
    const animation = element.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(${scale})` }, { transform: "none" }],
      { duration, easing: flight ? "ease-out" : FLIGHT_EASING },
    );
    flight = { animation, to, endsAt: performance.now() + duration };
    setFlying(true);
    element.style.zIndex = "2";
    element.style.pointerEvents = "none";
    // An older flight may still report in after it was replaced.
    animation.onfinish = () => { if (flight?.animation === animation) land(); };
  });
  return () => {
    cancelAnimationFrame(frame);
    const rect = element.getBoundingClientRect();
    // Keep the first departure point if this place never got to show the cube.
    if (!departure && rect.width) departure = rect;
    docked = false;
    queueMicrotask(() => {
      // The next page isn't ready yet. Wait on screen, exactly where we were.
      if (docked || !departure) return;
      land();
      const { left, top, width, height } = departure;
      element.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${width}px;height:${height}px;z-index:1;pointer-events:none`;
      document.body.append(element);
      redraw(width, height);
    });
  };
}
