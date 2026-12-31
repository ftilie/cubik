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

/** Where the cube is on screen. It is sized by the shorter side of its area. */
interface Spot { x: number; y: number; size: number }

const spotOf = ({ left, top, width, height }: DOMRect): Spot => ({ x: left + width / 2, y: top + height / 2, size: Math.min(width, height) });
const minus = (a: Spot, b: Spot): Spot => ({ x: a.x - b.x, y: a.y - b.y, size: a.size - b.size });
const length = ({ x, y, size }: Spot) => Math.abs(x) + Math.abs(y) + Math.abs(size);

/** The curve cubic-bezier(0.3, 0, 0.1, 1): sets off quickly and arrives gently. */
function ease(time: number) {
  if (time >= 1) return 1;
  let low = 0, high = 1, t = time;
  for (let i = 0; i < 20; i++) {
    if (3 * (1 - t) ** 2 * t * 0.3 + 3 * (1 - t) * t ** 2 * 0.1 + t ** 3 < time) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return 3 * (1 - t) * t ** 2 + t ** 3;
}

/**
 * How far the cube still is from its place, as distances that each shrink to nothing in their own
 * time. When its place moves during a flight, because the page is still settling or the user is
 * already on to the next one, that adds a distance. So the cube never jumps, or even changes pace abruptly.
 *
 * This is done by hand because Safari ends the browser's own animations early, and the cube then
 * skips the last part of the way.
 */
let gaps: { by: Spot; elapsed: number }[] = [];
let target: Spot | null = null;
let frame = 0;
let lastFrame: number | null = null;

let departure: DOMRect | null = null;
let docked = false;

/** Page content waits for this to clear before it fades in. See `fillIn`. */
const setFlying = (flying: boolean) => {
  if (flying) document.documentElement.dataset.cube = "flying";
  else delete document.documentElement.dataset.cube;
};

function land() {
  cancelAnimationFrame(frame);
  gaps = [];
  target = null;
  lastFrame = null;
  setFlying(false);
  const { style } = stageHost();
  style.transform = style.zIndex = style.pointerEvents = "";
}

const gapNow = () => gaps.reduce<Spot>((sum, { by, elapsed }) => {
  const left = 1 - ease(elapsed / FLIGHT_MS);
  return { x: sum.x + by.x * left, y: sum.y + by.y * left, size: sum.size + by.size * left };
}, { x: 0, y: 0, size: 0 });

/** Draws the cube on its way. `from` is where it is on screen, if it has just been put in another place. */
function fly(now: number, from?: Spot) {
  const element = stageHost();
  // Measured without the flight's own transform.
  const area = element.offsetParent?.getBoundingClientRect();
  if (!area?.width || !area.height) return land();
  const place = spotOf(area);
  const moved = from ? minus(minus(from, place), gapNow()) : target ? minus(target, place) : null;
  if (moved && length(moved) > 0.01) gaps.push({ by: moved, elapsed: 0 });
  // By time drawn, not time passed, so a page that is slow to load doesn't make the cube skip ahead.
  // Changing places counts too, or the cube would pause for a frame when that happens on the way.
  const passed = lastFrame === null ? 0 : Math.min(now - lastFrame, 34);
  for (const gap of gaps) gap.elapsed += passed;
  lastFrame = now;
  target = place;
  gaps = gaps.filter(({ elapsed }) => elapsed < FLIGHT_MS);
  if (!gaps.length) return land();
  const { x, y, size } = gapNow();
  element.style.transform = `translate(${x}px, ${y}px) scale(${(place.size + size) / place.size})`;
  element.style.zIndex = "2";
  element.style.pointerEvents = "none";
  frame = requestAnimationFrame((time) => fly(time));
}

/** Puts the cube in a new place and flies it there from wherever it was on screen. */
export function dock(slot: HTMLElement): () => void {
  const element = stageHost();
  docked = true;
  cancelAnimationFrame(frame);
  element.style.cssText = "position:absolute;inset:0";
  slot.prepend(element);
  if (element.offsetWidth && element.offsetHeight) redraw(element.offsetWidth, element.offsetHeight);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (departure && !still) setFlying(true);
  // Wait until the router has settled the scroll position. This still runs before the next paint.
  frame = requestAnimationFrame((now) => {
    const from = departure && spotOf(departure);
    departure = null;
    if (!from || still) return land();
    fly(now, from);
    // A page that takes over from its loading state may differ from it by a hair. Nothing should wait for that.
    if (gaps.every(({ by }) => length(by) < 12)) setFlying(false);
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
