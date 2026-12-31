"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera,
  Quaternion, SphereGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { baseOf, faceletAt, FACELETS, moveFor, turnOf, type Axis, type Face, type Facelet, type Move, type Vec3 } from "../engine";
import type { TurnEvent } from "../store/cube-store";
import { Celebration } from "./celebration";
import { between, lookFrom, place, poseOf, straighten, turnBetween, type Pose } from "./pose";
import { FLIGHT_MS, onRedraw, stageHost, useStageStore } from "./stage-store";
import { sticker as stickerColors } from "@/theme/tokens";

export interface CubeSceneProps {
  state: string;
  turn?: TurnEvent | null;
  /** Dragging a sticker turns its layer. Without this, dragging anywhere orbits. */
  onTurn?: (move: Move) => void;
  onSticker?: (facelet: number) => void;
  /** Draws an arrow around the layer that turns next. */
  hint?: Move | null;
  /** Swings the camera to a face. Pass a new object to repeat the same face. */
  focus?: { face: Face | "home" } | null;
  autoRotate?: boolean;
  /** Spins the cube and throws confetti once it stops turning. Pass a new number each time. */
  celebrate?: number | null;
  zoom?: boolean;
  onReady?: () => void;
  /** Names the page's cube. When it changes, the cube has arrived on another page. */
  view: string;
  /** Whether the page behind the cube is dark. */
  dark?: boolean;
}

// Geometry and materials are shared by every cube in the app.


/** Corner radii of a tile, starting at the top right and going counterclockwise. */
type Radii = readonly [number, number, number, number];

/**
 * A flat plate with a crisp bevel. Each corner has its own radius, because on a speedcube
 * only the corners where four pieces meet are cut away.
 */
function plate({ half, radii, depth, bevel, dome }: { half: number; radii: Radii; depth: number; bevel: number; dome: number }) {
  const ARC = 12, EDGE = 5, BEVEL = 4, CAP = 5;
  const positions: number[] = [], normals: number[] = [], index: number[] = [];

  /** The outline moved inward, as points with their outward directions. */
  const outline = (inset: number) => {
    const arcs = radii.map((radius, corner) => {
      const reach = Math.max(radius - inset, 0.0001);
      const [sx, sy] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][corner];
      return Array.from({ length: ARC + 1 }, (_, i) => {
        const angle = (corner + i / ARC) * QUARTER;
        const nx = Math.cos(angle), ny = Math.sin(angle);
        return { x: sx * (half - inset - reach) + nx * reach, y: sy * (half - inset - reach) + ny * reach, nx, ny };
      });
    });
    return arcs.flatMap((arc, corner) => {
      const from = arc[ARC], to = arcs[(corner + 1) % 4][0];
      const edge = Array.from({ length: EDGE - 1 }, (_, i) => {
        const t = (i + 1) / EDGE;
        return { ...from, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      });
      return [...arc, ...edge];
    });
  };

  const sides = 4 * (ARC + EDGE);
  let rings = 0;
  const ring = (points: { x: number; y: number; z: number; normal: [number, number, number] }[]) => {
    for (const { x, y, z, normal } of points) {
      positions.push(x, y, z);
      normals.push(...new Vector3(...normal).normalize().toArray());
    }
    if (rings++) {
      const here = (rings - 1) * sides, below = here - sides;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        index.push(below + i, below + j, here + j, below + i, here + j, here + i);
      }
    }
  };

  // Closed at the back, since turning a layer can reveal it.
  for (const t of [0.0001, 1]) ring(outline(0).map(({ x, y }) => ({ x: x * t, y: y * t, z: 0, normal: [0, 0, -1] })));
  ring(outline(0).map(({ x, y, nx, ny }) => ({ x, y, z: 0, normal: [nx, ny, 0] })));
  for (let i = 0; i <= BEVEL; i++) {
    const angle = (i / BEVEL) * QUARTER;
    const inset = bevel * (1 - Math.cos(angle)), z = depth - bevel * (1 - Math.sin(angle));
    ring(outline(inset).map(({ x, y, nx, ny }) => ({ x, y, z, normal: [nx * Math.cos(angle), ny * Math.cos(angle), Math.sin(angle)] })));
  }
  const rim = outline(bevel);
  for (let i = 0; i <= CAP; i++) {
    const t = Math.max(1 - i / CAP, 0.0001);
    ring(rim.map(({ x, y }) => ({
      x: x * t, y: y * t, z: depth + dome * (1 - t * t),
      normal: [(2 * dome * x * t) / half ** 2, (2 * dome * y * t) / half ** 2, 1],
    })));
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

const QUARTER = Math.PI / 2;
const SHELL_DEPTH = 0.3;
const shapes = new Map<string, { shell: BufferGeometry; tile: BufferGeometry }>();

/** The shell and tile for one side of a piece. There are nine shapes, shared by all six faces. */
function shapeFor({ position, normal }: Facelet, rotation: Quaternion) {
  const across = new Vector3(1, 0, 0).applyQuaternion(rotation), up = new Vector3(0, 1, 0).applyQuaternion(rotation);
  const inner = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => {
    // Four pieces meet at this corner unless it lies on the outside of the cube.
    const corner = new Vector3(...position).addScaledVector(across, x / 2).addScaledVector(up, y / 2).toArray();
    return corner.every((v, axis) => normal[axis] || Math.abs(v) < 1);
  });
  const key = inner.join();
  let shape = shapes.get(key);
  if (!shape) {
    const radii = (cut: number, tight: number) => inner.map((is) => (is ? cut : tight)) as unknown as Radii;
    shape = {
      shell: plate({ half: 0.494, radii: radii(0.31, 0.085), depth: SHELL_DEPTH, bevel: 0.034, dome: 0 }),
      tile: plate({ half: 0.457, radii: radii(0.275, 0.075), depth: 0.026, bevel: 0.013, dome: 0.018 }),
    };
    shapes.set(key, shape);
  }
  return shape;
}

const CORE = new RoundedBoxGeometry(0.76, 0.76, 0.76, 3, 0.1);
/** Fills the middle. A sphere looks the same however the layers around it turn. */
const HUB = new SphereGeometry(1.3, 48, 32);
/**
 * Thin discs in the seams between layers, so no daylight shows through from low angles.
 * They stay still while layers turn past them, so their rims must stay inside a turning
 * face: 0.5 from the middle, a radius of 1.4 reaches 1.487, and the tiles start at 1.49.
 */
const SEAM = new CylinderGeometry(1.4, 1.4, 0.011, 64);
const SEAMS = [0, 1, 2].flatMap((axis) => [-0.5, 0.5].map((at) => {
  const position: [number, number, number] = [0, 0, 0];
  position[axis] = at;
  const direction = new Vector3().setComponent(axis, 1);
  return { position, rotation: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction) };
}));
const BODY = new MeshPhysicalMaterial({ color: "#121316", roughness: 0.52, envMapIntensity: 0.6 });
const COLORS = Object.fromEntries(Object.entries(stickerColors).map(([key, color]) => [key, new Color(color)]));
/** Each tile has its own material, so its colour can fade independently. They share one shader. */
const TILE_MATERIALS = FACELETS.map(() => new MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
/** When each tile joins a colour change: a ripple from the top left, from 0 to 1. */
const RIPPLE = FACELETS.map(({ position: [x, y, z] }) => (x - y + z + 3) / 6);
const HINT_MATERIAL = new MeshBasicMaterial({ color: "#0a84ff" });

const Z = new Vector3(0, 0, 1);
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

const CUBIES = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z] as Vec3)))
  .filter((p) => p.some(Boolean))
  .map((position) => ({
    position,
    sides: FACELETS.filter((f) => f.position.every((v, i) => v === position[i])).map((f) => {
      const rotation = new Quaternion().setFromUnitVectors(Z, new Vector3(...f.normal));
      const at = (distance: number) => f.normal.map((v) => v * distance) as [number, number, number];
      return { index: f.index, rotation, shell: at(0.496 - SHELL_DEPTH), tile: at(0.49), shape: shapeFor(f, rotation) };
    }),
  }));

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const glide = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const settle = (t: number) => 1 - (1 - t) ** 4;
/** How fast a held layer closes in on the finger, as a share of the gap per second. */
const FOLLOW_RATE = 28;
/** How long a layer takes to snap into its new place. */
const SNAP_MS = 340;

/**
 * Animations advance by time drawn, not time passed. After a stall or a hidden tab they
 * carry on from where they were, rather than leaping ahead.
 */
const advance = (elapsed: number | null, delta: number) => (elapsed === null ? 0 : elapsed + Math.min(delta * 1000, 64));

/** A layer held by the user's finger. */
interface Grip {
  axis: Axis;
  layer: number;
  /** Where the finger is, or once released, where the layer will rest, and where the layer has got to, in radians. */
  target: number;
  shown: number;
  released: boolean;
  /** Set while the layer snaps to a new place, rather than following the finger or falling back. */
  snap: { from: number; elapsed: number | null } | null;
  /**
   * Reports the turn. Updating the page takes long enough to hold up the cube, so a layer that is
   * let go moves first, and this waits until it has arrived. Null when there is nothing to report.
   */
  land: (() => void) | null;
}

function snapTo(grip: Grip, quarters: number) {
  grip.target = quarters * QUARTER;
  grip.snap = quarters ? { from: grip.shown, elapsed: null } : null;
}

function land(grip: Grip | null) {
  const report = grip?.land;
  if (!grip || !report) return;
  grip.land = null;
  report();
}

interface Animation {
  axis: Axis;
  layers: readonly number[];
  /** Offset from the logical state at the start, in radians. It always eases to zero. */
  from: number;
  ms: number;
  elapsed: number | null;
  curve: (t: number) => number;
}

/**
 * Draws the logical state. A turn is shown by starting its layer rotated back to where it
 * came from and easing that offset to zero. Turns that arrive mid-animation wait briefly
 * in a queue, so quick input flows; the last thing drawn is always the logical state.
 */
function Cubies({ state, turn, view, gripRef, animationRef }: Pick<CubeSceneProps, "state" | "turn" | "view"> & { gripRef: RefObject<Grip | null>; animationRef: RefObject<Animation | null> }) {
  const pieces = useRef<(Group | null)[]>([]);
  const fade = useRef<{ from: Color[]; to: string; ms: number; ripple: number; elapsed: number | null } | null>(null);
  const seenView = useRef<string | null>(null);
  const queue = useRef<{ state: string; turn: TurnEvent }[]>([]);
  const seen = useRef(turn?.id);
  const latest = useRef(state);
  const shown = useRef(state);
  const invalidate = useThree((s) => s.invalidate);

  const paint = (next: string) => {
    fade.current = null;
    TILE_MATERIALS.forEach((material, i) => material.color.copy(COLORS[next[i]]));
  };

  const pose = (axis: Axis, layers: readonly number[], angle: number) => {
    const rotation = new Quaternion().setFromAxisAngle(AXES[axis], angle);
    CUBIES.forEach(({ position }, i) => {
      const piece = pieces.current[i];
      if (!piece) return;
      piece.position.set(...position);
      piece.quaternion.identity();
      if (layers.includes(position[axis])) {
        piece.position.applyQuaternion(rotation);
        piece.quaternion.copy(rotation);
      }
    });
  };

  const begin = (next: string, event: TurnEvent, hurry: number) => {
    const { axis, layers, quarters } = turnOf(event.move);
    const held = gripRef.current;
    const handover = held?.released && !held.land && held.axis === axis && layers.length === 1 && layers[0] === held.layer;
    gripRef.current = null;
    paint(next);
    animationRef.current = {
      axis, layers, elapsed: null,
      // A half turn goes the way it was dragged, whichever way its move is written.
      from: handover ? held.shown - held.target : -quarters * QUARTER,
      // What is left of the snap, which is the same curve over the time that remains.
      ms: handover ? Math.max(1, SNAP_MS - (held.snap?.elapsed ?? 0)) : event.ms / hurry,
      curve: handover ? settle : glide,
    };
    pose(axis, layers, animationRef.current.from);
  };

  useLayoutEffect(() => {
    latest.current = state;
    // Arriving on another page shows a different cube, whose last turn is old news.
    const arrived = seenView.current !== view;
    const opening = seenView.current === null;
    const isNew = turn && turn.id !== seen.current && !arrived;
    seen.current = turn?.id;
    seenView.current = view;
    if (opening || reducedMotion()) {
      queue.current = [];
      animationRef.current = null;
      gripRef.current = null;
      paint(state);
      pose(0, [], 0);
    } else if (isNew) {
      if (animationRef.current && queue.current.length < 4) queue.current.push({ state, turn });
      else {
        queue.current = [];
        begin(state, turn, 1);
      }
    } else {
      // A jump. Any layer still turning finishes on its own while the colours change.
      queue.current = [];
      gripRef.current = null;
      if (!animationRef.current) pose(0, [], 0);
      if (state !== (fade.current?.to ?? shown.current)) {
        fade.current = {
          from: TILE_MATERIALS.map((m) => m.color.clone()), to: state, elapsed: null,
          ms: arrived ? 380 : 260, ripple: arrived ? 340 : 0,
        };
      }
    }
    shown.current = state;
    invalidate();
    // The helpers only touch refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, turn, view, invalidate]);

  useFrame((_, delta) => {
    const change = fade.current;
    if (!change) return;
    const elapsed = (change.elapsed = advance(change.elapsed, delta));
    TILE_MATERIALS.forEach((material, i) => {
      const t = MathUtils.smoothstep(elapsed - RIPPLE[i] * change.ripple, 0, change.ms);
      material.color.lerpColors(change.from[i], COLORS[change.to[i]], t);
    });
    if (elapsed >= change.ms + change.ripple) fade.current = null;
    invalidate();
  });

  useFrame((_, delta) => {
    const held = gripRef.current;
    if (held) {
      if (animationRef.current) {
        // Grabbing the cube mid-turn finishes that turn at once.
        animationRef.current = null;
        queue.current = [];
        paint(latest.current);
      }
      if (held.snap) {
        held.snap.elapsed = advance(held.snap.elapsed, delta);
        held.shown = MathUtils.lerp(held.snap.from, held.target, settle(Math.min(1, held.snap.elapsed / SNAP_MS)));
      } else held.shown += (held.target - held.shown) * (1 - Math.exp(-FOLLOW_RATE * Math.min(delta, 0.05)));
      pose(held.axis, [held.layer], held.shown);
      if (held.released && !held.target && Math.abs(held.shown) < 0.002) {
        gripRef.current = null;
        pose(held.axis, [], 0);
      }
      if (held.released && Math.abs(held.target - held.shown) < 0.02) land(held);
      if (held.released || Math.abs(held.target - held.shown) > 0.0005) invalidate();
      return;
    }
    const active = animationRef.current;
    if (!active) return;
    active.elapsed = advance(active.elapsed, delta);
    const t = Math.min(1, active.elapsed / active.ms);
    pose(active.axis, active.layers, active.from * (1 - active.curve(t)));
    if (t === 1) {
      animationRef.current = null;
      const next = queue.current.shift();
      if (next) begin(next.state, next.turn, 1.6 + queue.current.length);
    }
    invalidate();
  });

  return (
    <group dispose={null}>
      <mesh geometry={HUB} material={BODY} receiveShadow />
      {SEAMS.map(({ position, rotation }, i) => <mesh key={`seam-${i}`} geometry={SEAM} material={BODY} position={position} quaternion={rotation} />)}
      {CUBIES.map(({ position, sides }, i) => (
        <group key={i} ref={(g) => { pieces.current[i] = g; }} position={[...position]}>
          <mesh geometry={CORE} material={BODY} castShadow receiveShadow />
          {sides.map(({ index, rotation, shell, tile, shape }) => (
            <Fragment key={index}>
              <mesh geometry={shape.shell} material={BODY} position={shell} quaternion={rotation} castShadow receiveShadow />
              <mesh geometry={shape.tile} material={TILE_MATERIALS[index]} position={tile} quaternion={rotation} receiveShadow />
            </Fragment>
          ))}
        </group>
      ))}
    </group>
  );
}

function Hint({ move }: { move: Move }) {
  const { axis, layers, quarters } = turnOf(move);
  const reach = 2.28;
  const arc = Math.PI * 0.8;
  const plane = new Quaternion().setFromUnitVectors(Z, AXES[axis]);
  // Centre the arrow on the side facing the viewer, so its head is never behind the cube.
  const toward = eye.position.clone().applyQuaternion(plane.clone().invert());
  const middle = Math.atan2(toward.y, toward.x);
  const direction = Math.sign(quarters);
  const tip = middle + (direction * arc) / 2;
  const center: [number, number, number] = [0, 0, 0];
  center[axis] = layers.length === 1 ? layers[0] : 0;
  return (
    <group position={center} quaternion={plane}>
      <mesh material={HINT_MATERIAL} rotation={[0, 0, middle - arc / 2]}><torusGeometry args={[reach, 0.026, 12, 96, arc]} /></mesh>
      <mesh
        material={HINT_MATERIAL}
        position={[Math.cos(tip) * reach, Math.sin(tip) * reach, 0]}
        rotation={[0, 0, direction > 0 ? tip : tip + Math.PI]}
      >
        <coneGeometry args={[0.1, 0.24, 32]} />
      </mesh>
    </group>
  );
}

/** Shows the next move only once the cube has made the last one, so the arrow never runs ahead of it. */
function NextHint({ move, turn, animationRef }: { move: Move | null; turn?: TurnEvent | null; animationRef: RefObject<Animation | null> }) {
  const group = useRef<Group>(null);
  const shown = useStageStore((s) => s.hint);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [move, invalidate]);
  useEffect(() => () => useStageStore.setState({ hint: null }), []);
  useFrame(() => {
    const turning = animationRef.current !== null;
    if (!turning && shown !== move) useStageStore.setState({ hint: move });
    // While the cube makes some other move, such as a step back, the old arrow would be wrong.
    if (group.current) group.current.visible = !turning || turn?.move === shown;
  });
  return <group ref={group}>{shown && <Hint move={shown} />}</group>;
}

/** Reports the first drawn frame, so the loading state can hand over without a flash. */
function Ready({ onReady }: { onReady?: () => void }) {
  const told = useRef(false);
  useFrame(() => {
    if (told.current) return;
    told.current = true;
    onReady?.();
  });
  return null;
}

const VIEWS: Record<Face | "home", Vec3> = {
  home: [0.62, 0.55, 0.86],
  U: [0.22, 1, 0.42], D: [0.22, -1, 0.42], F: [0.34, 0.36, 1], R: [1, 0.36, 0.34], L: [-1, 0.36, 0.34], B: [-0.34, 0.36, -1],
};
const FOV = 30;
/** Far enough away for the whole cube, and the arrow around it, to be in frame. */
const DISTANCE = 2.8 / Math.sin(MathUtils.degToRad(FOV / 2));

/**
 * Fits the view to the shorter side of the canvas by widening the lens, never by stepping back. So the
 * cube has the same perspective in every place, and a size that depends on that side alone. Without
 * this its shape would jump when it moves to a page where its area has other proportions.
 */
function fit(camera: PerspectiveCamera, width: number, height: number) {
  camera.aspect = width / height;
  camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(FOV / 2)) / Math.min(1, camera.aspect)));
  camera.updateProjectionMatrix();
}

const poseFor = (face: Face | "home") => lookFrom(VIEWS[face]);
const HOME_POSE = poseFor("home");

/**
 * The angle the cube was last left at. All pages share it, so the cube doesn't turn on its way
 * from one to another. Pages that turn it themselves, to spin it or show a face, don't change it.
 */
let resting = HOME_POSE;

const openingPose = (focus: CubeSceneProps["focus"]) => (focus ? poseFor(focus.face) : resting);

/**
 * Where the cube is seen from, in its own coordinates. The real camera never leaves the home
 * view: the cube turns in front of it instead, as in the hand, so whichever faces are in view,
 * including the top and bottom, get the same light, reflections and shadow.
 */
const eye = new PerspectiveCamera();
const HOME = new Vector3(...VIEWS.home).normalize();
const FROM_HOME = HOME_POSE.turn.clone().invert();
/** The rotation of the room as the cube sees it. The cube's own rotation is the inverse. */
const roomRotation = () => eye.quaternion.clone().multiply(FROM_HOME);

/** Dragging orbits only while this is on. Turning a layer switches it off. */
const orbit = { enabled: true };
/** One full turn of the whole cube, to celebrate. */
interface Twirl {
  elapsed: number | null;
  /** How far it has turned, in radians. */
  turned: number;
  /** Where it started, and so where it ends. */
  home: Pose | null;
}
const TWIRL_MS = 1500;
const ZOOM = { min: 0.7, max: 1.5 };

/**
 * Moves the eye. Dragging has no poles to stop at: the cube tumbles freely, as it would in
 * the hand, which orbit controls with a fixed "up" cannot do.
 */
function Rig({ focus, autoRotate, zoom, view, twirlRef }: Pick<CubeSceneProps, "focus" | "autoRotate" | "zoom" | "view"> & { twirlRef: RefObject<Twirl | null> }) {
  const glideRef = useRef<{ from: Pose; to: Pose; elapsed: number | null; ms: number } | null>(null);
  /** Rotation still to be applied, in radians, so that a drag eases out. */
  const pending = useRef({ x: 0, y: 0 });
  const dragging = useRef(false);
  const atView = useRef(view);
  const spinning = useRef(autoRotate);
  const guided = useRef(false);
  useEffect(() => {
    spinning.current = autoRotate;
    guided.current = Boolean(autoRotate || (focus && focus.face !== "home"));
  }, [autoRotate, focus]);
  const gl = useThree((s) => s.gl);
  const setSize = useThree((s) => s.setSize);
  const store = useThree((s) => s.get);
  const set = useThree((s) => s.set);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { width, height } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  // The canvas measures itself a moment late. When the cube has just moved to another page, that
  // would put it back to the size it had on the last one. So only its real size is ever accepted.
  useLayoutEffect(() => {
    const original = store().setSize;
    set({
      setSize: (w, h, top, left) => {
        const { offsetWidth, offsetHeight } = stageHost();
        const real = { width: offsetWidth || w, height: offsetHeight || h };
        const { size } = store();
        if (size.width !== real.width || size.height !== real.height) original(real.width, real.height, top, left);
      },
    });
    return () => set({ setSize: original });
  }, [store, set]);

  useLayoutEffect(() => {
    fit(camera, width, height);
    // Resizing clears the canvas. Draw again before the browser can show it empty.
    gl.render(scene, camera);
    invalidate();
  }, [camera, width, height, gl, scene, invalidate]);

  useEffect(() => {
    const redraw = (w: number, h: number) => {
      setSize(w, h);
      fit(camera, w, h);
      gl.render(scene, camera);
      invalidate();
    };
    onRedraw(redraw);
    // The canvas would follow a frame late while its place changes size, as when the timeline slides in or out.
    const host = stageHost();
    const observer = new ResizeObserver(() => {
      const { offsetWidth: w, offsetHeight: h } = host;
      const { size } = store();
      if (w && h && (w !== size.width || h !== size.height)) redraw(w, h);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [gl, scene, camera, setSize, store, invalidate]);

  // Leaving a page: keep its angle, or the one it was heading for.
  useEffect(() => () => {
    if (!guided.current) resting = glideRef.current?.to ?? twirlRef.current?.home ?? poseOf(eye, DISTANCE);
    glideRef.current = null;
    twirlRef.current = null;
  }, [view, twirlRef]);

  useEffect(() => {
    const arrived = atView.current !== view;
    atView.current = view;
    if (!arrived && !focus) return;
    const from = poseOf(eye, DISTANCE);
    // A cube that is always rotating has no angle worth returning to. It only straightens up.
    const to = arrived && spinning.current ? straighten(from, HOME_POSE) : arrived ? openingPose(focus) : poseFor(focus!.face);
    // Big turns take longer, so the cube never whips round.
    const angle = turnBetween(from, to);
    pending.current = { x: 0, y: 0 };
    glideRef.current = { from, to, elapsed: null, ms: reducedMotion() ? 0 : Math.max(arrived ? FLIGHT_MS : 520, angle * 720) };
    invalidate();
  }, [view, focus, invalidate]);

  useEffect(() => {
    const canvas = gl.domElement;
    const fingers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const zoomBy = (factor: number) => {
      glideRef.current = null;
      eye.position.setLength(MathUtils.clamp(eye.position.length() * factor, DISTANCE * ZOOM.min, DISTANCE * ZOOM.max));
      invalidate();
    };
    const down = (e: PointerEvent) => {
      if (e.button > 0) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragging.current = true;
      // Catching the cube stops it.
      twirlRef.current = null;
    };
    const move = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (!last) return;
      const before = fingers.size === 2 ? spread() : 0;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!orbit.enabled) return;
      if (fingers.size === 1) {
        glideRef.current = null;
        const pace = (Math.PI * 2 * 0.8) / canvas.clientHeight;
        pending.current.x += dx * pace;
        pending.current.y += dy * pace;
        invalidate();
      } else if (before && zoom) zoomBy(before / Math.max(spread(), 1));
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      dragging.current = fingers.size > 0;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      // Pinching a trackpad arrives as a wheel with Ctrl held and much smaller steps.
      const pixels = e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 8 : 1);
      zoomBy(Math.exp(MathUtils.clamp(pixels, -120, 120) * 0.001));
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    if (zoom) canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      dragging.current = false;
    };
  }, [gl, zoom, invalidate, twirlRef]);

  // Runs before the cube is posed to match.
  useFrame((_, delta) => {
    const active = glideRef.current;
    if (active) {
      twirlRef.current = null;
      active.elapsed = advance(active.elapsed, delta);
      const { from, to, ms } = active;
      const t = ms ? Math.min(1, active.elapsed / ms) : 1;
      const k = MathUtils.smootherstep(t, 0, 1);
      place(eye, between(from, to, k), DISTANCE);
      if (t === 1) glideRef.current = null;
      invalidate();
      return;
    }
    const left = pending.current;
    const share = 1 - Math.exp(-4.4 * Math.min(delta, 0.064));
    const x = left.x * share, y = left.y * share;
    left.x -= x;
    left.y -= y;
    let spin = autoRotate && !dragging.current && !reducedMotion() ? 0.115 * Math.min(delta, 0.064) : 0;
    const twirl = twirlRef.current;
    if (twirl) {
      twirl.home ??= poseOf(eye, DISTANCE);
      twirl.elapsed = advance(twirl.elapsed, delta);
      const turned = Math.PI * 2 * MathUtils.smootherstep(twirl.elapsed, 0, TWIRL_MS);
      spin += turned - twirl.turned;
      twirl.turned = turned;
      if (twirl.elapsed >= TWIRL_MS) twirlRef.current = null;
      invalidate();
    }
    if (Math.abs(x) + Math.abs(y) + spin < 1e-5) return;
    // Sideways turns about the room’s upright, so a level cube stays level; up and down about the screen.
    const upright = new Vector3(0, 1, 0).applyQuaternion(roomRotation());
    const across = new Vector3(1, 0, 0).applyQuaternion(eye.quaternion);
    const rotation = new Quaternion().setFromAxisAngle(upright, -x - spin).multiply(new Quaternion().setFromAxisAngle(across, -y));
    eye.position.applyQuaternion(rotation);
    eye.quaternion.premultiply(rotation).normalize();
    invalidate();
  }, -2);

  return null;
}

/** The lights and the floor, with the cube posed among them. */
function Room({ dark, children }: { dark: boolean; children: ReactNode }) {
  const cube = useRef<Group>(null);
  const floor = useRef<Group>(null);
  useFrame(({ camera }) => {
    if (!cube.current || !floor.current) return;
    camera.position.copy(HOME).multiplyScalar(eye.position.length());
    camera.lookAt(0, 0, 0);
    const rotation = roomRotation();
    // A tilted cube reaches further down, so the floor makes way for its corners.
    const { x, y, z } = new Vector3(0, 1, 0).applyQuaternion(rotation);
    floor.current.position.y = -1.5 * (Math.abs(x) + Math.abs(y) + Math.abs(z)) - 0.65;
    cube.current.quaternion.copy(rotation.invert());
  }, -1);
  return (
    <>
      {/* A small photo studio: one key light for form and shadow, softboxes for reflections. */}
      <ambientLight intensity={LIGHT.ambient} />
      <directionalLight
        position={[3.5, 8, 6.5]}
        intensity={LIGHT.key}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={5}
        shadow-normalBias={0.03}
        shadow-camera-left={-3.2} shadow-camera-right={3.2} shadow-camera-top={3.2} shadow-camera-bottom={-3.2}
      />
      <directionalLight position={[-3, 2, 8]} intensity={LIGHT.fill} />
      <directionalLight position={[8, 1, 1]} intensity={LIGHT.fill} />
      <directionalLight position={[-6, -3, -6]} intensity={LIGHT.rim} />
      <Environment resolution={256} frames={1} environmentIntensity={LIGHT.reflections}>
        <color attach="background" args={["#2a2b2f"]} />
        <Lightformer form="rect" intensity={2} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[9, 4, 1]} />
        {STRIPS.map((position, i) => <Lightformer key={i} form="rect" intensity={1.7} position={[...position]} target={[0, 0, 0]} scale={[2.4, 10, 1]} />)}
        <Lightformer form="rect" intensity={0.8} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[8, 8, 1]} />
      </Environment>
      <group ref={floor}>
        <ContactShadows ref={softenEdges} opacity={dark ? SHADOW.dark : SHADOW.light} scale={9} blur={3} far={3.4} resolution={256} />
      </group>
      <group ref={cube}>{children}</group>
    </>
  );
}

/**
 * How long a mouse or trackpad drag may stand still before its layer snaps into place without waiting
 * for the button. With three-finger drag, macOS reports letting go only well after the fingers have
 * lifted, which would leave the layer half turned meanwhile. Moving on picks the layer up again.
 */
const STILL_MS = 120;

/** One invisible box stands in for all 54 stickers, so picking costs a single raycast. */
function Pointer({ onTurn, onSticker, gripRef }: Pick<CubeSceneProps, "onTurn" | "onSticker"> & { gripRef: RefObject<Grip | null> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  // Whatever the user does next comes after the turn they just made, even if its layer is still moving.
  useEffect(() => {
    const flush = (e?: Event) => {
      // A click by pointer has already been seen as a pointerdown, and the one that follows letting go
      // of the cube is no new action. Clicks made by code or assistive technology have no detail.
      if (e?.type !== "click" || !(e as MouseEvent).detail) land(gripRef.current);
    };
    const events = ["pointerdown", "keydown", "click", "visibilitychange", "pagehide"];
    events.forEach((name) => window.addEventListener(name, flush, true));
    return () => {
      events.forEach((name) => window.removeEventListener(name, flush, true));
      flush();
    };
  }, [gripRef]);

  const down = (event: ThreeEvent<PointerEvent>) => {
    if (!event.face || cleanup.current || event.nativeEvent.button > 0) return;
    const normal = event.face.normal.toArray().map(Math.round) as [number, number, number];
    const hit = event.eventObject.worldToLocal(event.point.clone()).toArray();
    const cubie = hit.map((v) => MathUtils.clamp(Math.round(v), -1, 1)) as [number, number, number];
    const facelet = faceletAt(cubie, normal);
    const { clientX, clientY, pointerId } = event.nativeEvent;
    if (onTurn) orbit.enabled = false;
    let moved = false;
    let hold: { grip: Grip; x: number; y: number } | null = null;
    let last = { angle: 0, time: event.nativeEvent.timeStamp, speed: 0 };
    /** Where the pointer last came to a stop, give or take a tremble. */
    let stop = { x: clientX, y: clientY };
    let still: ReturnType<typeof setTimeout> | undefined;
    /** The quarter turns the layer has snapped to while the button is still down. */
    let snapped: number | null = null;

    /** The quarter turns to snap to. A quick flick counts as a turn even if it was short. */
    const nearest = (flicked: boolean) => {
      const flick = flicked && Math.abs(last.speed) > 0.0025 ? Math.sign(last.speed) * 0.6 : 0;
      return MathUtils.clamp(Math.round((last.angle + flick) / QUARTER + Math.sign(last.angle) * 0.18), -2, 2);
    };
    const snap = () => {
      if (!hold || gripRef.current !== hold.grip) return;
      snapped = nearest(true);
      snapTo(hold.grip, snapped);
      invalidate();
    };

    /** Picks the layer that this drag follows most closely on screen. */
    const grab = (dx: number, dy: number) => {
      eye.projectionMatrix.copy(camera.projectionMatrix);
      eye.updateMatrixWorld();
      const screen = (v: Vector3) => v.project(eye).multiply(new Vector3(size.width / 2, -size.height / 2, 0));
      const origin = screen(new Vector3(...hit));
      let best = 0;
      for (const along of [0, 1, 2] as Axis[]) {
        if (normal[along]) continue;
        const tip = screen(new Vector3(...hit).add(AXES[along])).sub(origin);
        const length = Math.max(tip.length(), 1);
        const score = Math.abs(tip.x * dx + tip.y * dy) / length;
        if (score <= best) continue;
        best = score;
        const spin = new Vector3(...normal).cross(AXES[along]).toArray();
        const axis = spin.findIndex((v) => Math.abs(v) > 0.5) as Axis;
        // Radians per pixel, so the layer keeps pace with the finger.
        const pace = (Math.sign(spin[axis]) * 0.95) / length ** 2;
        hold = { grip: { axis, layer: cubie[axis], target: 0, shown: 0, released: false, snap: null, land: null }, x: tip.x * pace, y: tip.y * pace };
      }
    };

    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - clientX, dy = e.clientY - clientY;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      if (!onTurn) return;
      if (!hold) {
        grab(dx, dy);
        if (hold) gripRef.current = (hold as { grip: Grip }).grip;
      }
      if (!hold) return;
      const strayed = Math.hypot(e.clientX - stop.x, e.clientY - stop.y);
      if (!strayed || (snapped !== null && strayed < 4)) return;
      snapped = null;
      hold.grip.snap = null;
      if (strayed >= 2) {
        stop = { x: e.clientX, y: e.clientY };
        clearTimeout(still);
        if (e.pointerType === "mouse") still = setTimeout(snap, STILL_MS);
      }
      hold.grip.target = MathUtils.clamp(dx * hold.x + dy * hold.y, -Math.PI, Math.PI);
      const elapsed = Math.max(1, e.timeStamp - last.time);
      last = { angle: hold.grip.target, time: e.timeStamp, speed: (hold.grip.target - last.angle) / elapsed };
      invalidate();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      cleanup.current?.();
      if (e.type === "pointerup" && !moved) onSticker?.(facelet);
      // Something else, such as playback, may have taken the layer over meanwhile.
      if (!hold || gripRef.current !== hold.grip) return;
      const held = hold.grip;
      held.released = true;
      const quarters = e.type === "pointerup" ? (snapped ?? nearest(e.timeStamp - last.time < 80)) : 0;
      // It may already be on its way.
      if (snapped === null || e.type !== "pointerup") snapTo(held, quarters);
      if (quarters) {
        const base = moveFor(held.axis, held.layer, quarters > 0 ? 1 : -1);
        held.land = () => onTurn?.(Math.abs(quarters) === 2 ? `${baseOf(base)}2` : base);
        if (reducedMotion()) land(held);
      }
      invalidate();
    };
    cleanup.current = () => {
      clearTimeout(still);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      orbit.enabled = true;
      cleanup.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return <mesh visible={false} onPointerDown={down}><boxGeometry args={[3, 3, 3]} /></mesh>;
}

/** The same in both themes: the cube is the content, so only the page around it changes. */
const LIGHT = { ambient: 0.3, key: 1.6, fill: 0.35, rim: 0.7, reflections: 0.9 };
/**
 * Tall strip lights in a ring, with dark gaps between them. A tile only looks glossy where the
 * edge of a light falls across it, so the ring gives every side in view an edge to catch. They reach
 * below the cube because its sides, seen from above, reflect what is low down.
 */
const STRIPS = Array.from({ length: 8 }, (_, i) => {
  const angle = ((i + 0.5) / 8) * Math.PI * 2;
  return [Math.sin(angle) * 8, 0, Math.cos(angle) * 8] as const;
});
/** A shadow needs to be stronger to show on a dark page. */
const SHADOW = { light: 0.34, dark: 0.55 };

/** Fades the floor shadow out before the edge of the canvas, where it would be cut off in a straight line. */
function softenEdges(shadow: Group | null) {
  shadow?.traverse((child) => {
    if (!(child instanceof Mesh) || !(child.material instanceof MeshBasicMaterial)) return;
    child.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec4 vOnScreen;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvOnScreen = gl_Position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec4 vOnScreen;")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nvec2 inset = 1.0 - abs(vOnScreen.xy / vOnScreen.w);\ngl_FragColor.a *= smoothstep(0.0, 0.32, min(inset.x, inset.y));");
    };
    child.material.customProgramCacheKey = () => "soft-edges";
    child.material.needsUpdate = true;
  });
}

export default function CubeScene({ state, turn, onTurn, onSticker, hint, focus, autoRotate, celebrate = null, zoom = false, onReady, view, dark = false }: CubeSceneProps) {
  const gripRef = useRef<Grip | null>(null);
  const animationRef = useRef<Animation | null>(null);
  const twirlRef = useRef<Twirl | null>(null);
  // Before the first frame, so the cube never appears at the wrong angle.
  useState(() => place(eye, openingPose(focus), DISTANCE));
  return (
    <Canvas
      shadows="percentage"
      // Ignore CSS transforms when measuring, so the entrance animation can scale the canvas.
      resize={{ offsetSize: true, scroll: false, debounce: 0 }}
      frameloop={autoRotate ? "always" : "demand"}
      dpr={[1, 2]}
      camera={{ fov: FOV, position: HOME.toArray(), near: 1, far: 60 }}
      gl={{ antialias: true, alpha: true, toneMapping: NeutralToneMapping }}
      style={{ touchAction: "none", cursor: onSticker ? "pointer" : "grab" }}
    >
      <Ready onReady={onReady} />
      <Rig focus={focus} autoRotate={autoRotate} zoom={zoom} view={view} twirlRef={twirlRef} />
      <Room dark={dark}>
        <Cubies state={state} turn={turn} view={view} gripRef={gripRef} animationRef={animationRef} />
        <NextHint key={view} move={hint ?? null} turn={turn} animationRef={animationRef} />
        {(onTurn || onSticker) && <Pointer onTurn={onTurn} onSticker={onSticker} gripRef={gripRef} />}
      </Room>
      <Celebration
        id={celebrate}
        view={view}
        animationRef={animationRef}
        onStart={() => { twirlRef.current = { elapsed: null, turned: 0, home: null }; }}
      />
    </Canvas>
  );
}
