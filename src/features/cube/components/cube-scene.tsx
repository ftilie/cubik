"use client";

import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import {
  BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera,
  Quaternion, SphereGeometry, Spherical, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { baseOf, faceletAt, FACELETS, moveFor, turnOf, type Axis, type Face, type Facelet, type Move, type Vec3 } from "../engine";
import type { TurnEvent } from "../store/cube-store";
import { FLIGHT_MS, onRedraw } from "./stage-store";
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
  zoom?: boolean;
  onReady?: () => void;
  /** Cubes with the same name share a remembered camera angle between visits. */
  view: string;
  /** Which theme to light the cube for. */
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
      tile: plate({ half: 0.457, radii: radii(0.275, 0.075), depth: 0.026, bevel: 0.013, dome: 0.005 }),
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
const TILE_MATERIALS = FACELETS.map(() => new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.25 }));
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

/**
 * Animations advance by time drawn, not time passed. After a stall or a hidden tab they
 * carry on from where they were, rather than leaping ahead.
 */
const advance = (elapsed: number | null, delta: number) => (elapsed === null ? 0 : elapsed + Math.min(delta * 1000, 64));

/** A layer held by the user's finger. */
interface Grip {
  axis: Axis;
  layer: number;
  /** Where the finger is, and where the layer has got to, in radians. */
  target: number;
  shown: number;
  released: boolean;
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
function Cubies({ state, turn, view, gripRef }: Pick<CubeSceneProps, "state" | "turn" | "view"> & { gripRef: RefObject<Grip | null> }) {
  const pieces = useRef<(Group | null)[]>([]);
  const fade = useRef<{ from: Color[]; to: string; ms: number; ripple: number; elapsed: number | null } | null>(null);
  const seenView = useRef<string | null>(null);
  const animation = useRef<Animation | null>(null);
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
    const handover = held?.released && held.axis === axis && layers.length === 1 && layers[0] === held.layer;
    gripRef.current = null;
    paint(next);
    animation.current = {
      axis, layers, elapsed: null,
      from: (handover ? held.shown : 0) - quarters * QUARTER,
      ms: event.ms / hurry,
      curve: handover ? settle : glide,
    };
    pose(axis, layers, animation.current.from);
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
      animation.current = null;
      gripRef.current = null;
      paint(state);
      pose(0, [], 0);
    } else if (isNew) {
      if (animation.current && queue.current.length < 4) queue.current.push({ state, turn });
      else {
        queue.current = [];
        begin(state, turn, 1);
      }
    } else {
      // A jump. Any layer still turning finishes on its own while the colours change.
      queue.current = [];
      gripRef.current = null;
      if (!animation.current) pose(0, [], 0);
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
      if (animation.current) {
        // Grabbing the cube mid-turn finishes that turn at once.
        animation.current = null;
        queue.current = [];
        paint(latest.current);
      }
      held.shown += (held.target - held.shown) * (1 - Math.exp(-28 * Math.min(delta, 0.05)));
      pose(held.axis, [held.layer], held.shown);
      if (held.released && Math.abs(held.shown) < 0.002) {
        gripRef.current = null;
        pose(held.axis, [], 0);
      }
      if (held.released || Math.abs(held.target - held.shown) > 0.0005) invalidate();
      return;
    }
    const active = animation.current;
    if (!active) return;
    active.elapsed = advance(active.elapsed, delta);
    const t = Math.min(1, active.elapsed / active.ms);
    pose(active.axis, active.layers, active.from * (1 - active.curve(t)));
    if (t === 1) {
      animation.current = null;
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
  const camera = useThree((s) => s.camera);
  const { axis, layers, quarters } = turnOf(move);
  const reach = 2.28;
  const arc = Math.PI * 0.8;
  const plane = new Quaternion().setFromUnitVectors(Z, AXES[axis]);
  // Centre the arrow on the side facing the viewer, so its head is never behind the cube.
  const toward = camera.position.clone().applyQuaternion(plane.clone().invert());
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

/** Where each cube was last seen from, as a direction whose length is the zoom (1 = default). */
const remembered = new Map<string, Vec3>();

function openingView(view: string, focus: CubeSceneProps["focus"]): Vec3 {
  const seen = remembered.get(view);
  if (seen && !focus) return seen;
  return new Vector3(...VIEWS[focus?.face ?? "home"]).normalize().toArray();
}

const shortestTurn = (from: number, to: number) => MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI;

function Rig({ focus, autoRotate, zoom, view }: Pick<CubeSceneProps, "focus" | "autoRotate" | "zoom" | "view">) {
  const fitted = useRef(1);
  const controls = useRef<OrbitControlsImpl>(null);
  const glideRef = useRef<{ from: Spherical; to: Spherical; elapsed: number | null; ms: number } | null>(null);
  const atView = useRef(view);
  const spinning = useRef(autoRotate);
  useEffect(() => { spinning.current = autoRotate; }, [autoRotate]);
  const gl = useThree((s) => s.gl);
  const setSize = useThree((s) => s.setSize);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { width, height } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  // Keep the whole cube, and the arrow around it, in frame at any aspect ratio.
  const half = MathUtils.degToRad(FOV / 2);
  const narrow = Math.atan(Math.tan(half) * Math.min(1, width / height));
  const distance = 2.8 / Math.sin(narrow);
  useLayoutEffect(() => {
    // Rescale rather than reset, so resizing keeps the user's zoom.
    camera.position.multiplyScalar(distance / fitted.current);
    fitted.current = distance;
    // Resizing clears the canvas. Draw again before the browser can show it empty.
    gl.render(scene, camera);
    invalidate();
  }, [camera, distance, width, height, gl, scene, invalidate]);

  useEffect(() => onRedraw((w, h) => {
    setSize(w, h);
    gl.render(scene, camera);
    invalidate();
  }), [gl, scene, camera, setSize, invalidate]);

  // Leaving a page: remember its angle, or where it was heading.
  useEffect(() => () => {
    const heading = glideRef.current && new Vector3().setFromSpherical(glideRef.current.to);
    remembered.set(view, (heading ?? camera.position.clone().divideScalar(fitted.current)).toArray());
    glideRef.current = null;
  }, [camera, view]);

  useEffect(() => {
    const arrived = atView.current !== view;
    atView.current = view;
    if (!arrived && !focus) return;
    const from = new Spherical().setFromVector3(camera.position.clone().divideScalar(fitted.current));
    const to = new Spherical().setFromVector3(new Vector3(...(arrived ? openingView(view, focus) : new Vector3(...VIEWS[focus!.face]).normalize().toArray())));
    // A cube that is always rotating has no angle worth returning to. It carries on from here.
    if (arrived && spinning.current) to.theta = from.theta;
    // Big turns take longer, so the cube never whips round.
    const angle = Math.abs(shortestTurn(from.theta, to.theta));
    glideRef.current = { from, to, elapsed: null, ms: reducedMotion() ? 0 : Math.max(arrived ? FLIGHT_MS : 520, angle * 720) };
    invalidate();
  }, [camera, view, focus, invalidate]);

  useFrame((_, delta) => {
    const active = glideRef.current;
    if (!active) return;
    active.elapsed = advance(active.elapsed, delta);
    const { from, to, ms } = active;
    const t = ms ? Math.min(1, active.elapsed / ms) : 1;
    const k = MathUtils.smootherstep(t, 0, 1);
    // Go round whichever way is shorter.
    const around = shortestTurn(from.theta, to.theta);
    const now = new Spherical(MathUtils.lerp(from.radius, to.radius, k) * distance, MathUtils.lerp(from.phi, to.phi, k), from.theta + around * k);
    camera.position.setFromSpherical(now);
    camera.lookAt(0, 0, 0);
    if (t === 1) glideRef.current = null;
    invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableZoom={zoom}
      minDistance={distance * 0.7}
      maxDistance={distance * 1.5}
      rotateSpeed={0.8}
      dampingFactor={0.07}
      autoRotate={autoRotate && !reducedMotion()}
      autoRotateSpeed={1.1}
      onStart={() => { glideRef.current = null; }}
    />
  );
}

/** One invisible box stands in for all 54 stickers, so picking costs a single raycast. */
function Pointer({ onTurn, onSticker, gripRef }: Pick<CubeSceneProps, "onTurn" | "onSticker"> & { gripRef: RefObject<Grip | null> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const down = (event: ThreeEvent<PointerEvent>) => {
    if (!event.face || cleanup.current || event.nativeEvent.button > 0) return;
    const normal = event.face.normal.toArray().map(Math.round) as [number, number, number];
    const hit = event.point.toArray();
    const cubie = hit.map((v) => MathUtils.clamp(Math.round(v), -1, 1)) as [number, number, number];
    const facelet = faceletAt(cubie, normal);
    const { clientX, clientY, pointerId } = event.nativeEvent;
    const controls = get().controls as OrbitControlsImpl | null;
    if (onTurn && controls) controls.enabled = false;
    let moved = false;
    let hold: { grip: Grip; x: number; y: number } | null = null;
    let last = { angle: 0, time: event.nativeEvent.timeStamp, speed: 0 };

    /** Picks the layer that this drag follows most closely on screen. */
    const grab = (dx: number, dy: number) => {
      const screen = (v: Vector3) => v.project(camera).multiply(new Vector3(size.width / 2, -size.height / 2, 0));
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
        hold = { grip: { axis, layer: cubie[axis], target: 0, shown: 0, released: false }, x: tip.x * pace, y: tip.y * pace };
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
      // A quick flick counts as a turn even if it was short.
      const flick = Math.abs(last.speed) > 0.0025 && e.timeStamp - last.time < 80 ? Math.sign(last.speed) * 0.6 : 0;
      const quarters = e.type === "pointerup" ? MathUtils.clamp(Math.round((held.target + flick) / QUARTER + Math.sign(held.target) * 0.18), -2, 2) : 0;
      if (quarters) {
        const base = moveFor(held.axis, held.layer, quarters > 0 ? 1 : -1);
        onTurn?.(Math.abs(quarters) === 2 ? `${baseOf(base)}2` : base);
      } else held.target = 0;
      invalidate();
    };
    cleanup.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (controls) controls.enabled = true;
      cleanup.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return <mesh visible={false} onPointerDown={down}><boxGeometry args={[3, 3, 3]} /></mesh>;
}

/** A bright room for the light theme, and a dim one with a single lamp for the dark theme. */
const LIGHTING = {
  light: { ambient: 0.75, key: 1.5, fill: 0.35, rim: 0.7, reflections: 0.85, shadow: 0.34 },
  dark: { ambient: 0.6, key: 1.4, fill: 0.35, rim: 0.6, reflections: 0.75, shadow: 0.55 },
};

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

export default function CubeScene({ state, turn, onTurn, onSticker, hint, focus, autoRotate, zoom = false, onReady, view, dark = false }: CubeSceneProps) {
  const gripRef = useRef<Grip | null>(null);
  const [opening] = useState(() => openingView(view, focus));
  const light = dark ? LIGHTING.dark : LIGHTING.light;
  return (
    <Canvas
      shadows="percentage"
      // Ignore CSS transforms when measuring, so the entrance animation can scale the canvas.
      resize={{ offsetSize: true }}
      frameloop={autoRotate ? "always" : "demand"}
      dpr={[1, 2]}
      camera={{ fov: FOV, position: [...opening], near: 1, far: 60 }}
      gl={{ antialias: true, alpha: true, toneMapping: NeutralToneMapping }}
      style={{ touchAction: "none", cursor: onSticker ? "pointer" : "grab" }}
    >
      <Ready onReady={onReady} />
      {/* A small photo studio: one key light for form and shadow, softboxes for reflections. */}
      <ambientLight intensity={light.ambient} />
      <directionalLight
        position={[3.5, 8, 6.5]}
        intensity={light.key}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={5}
        shadow-normalBias={0.03}
        shadow-camera-left={-3.2} shadow-camera-right={3.2} shadow-camera-top={3.2} shadow-camera-bottom={-3.2}
      />
      <directionalLight position={[-3, 2, 8]} intensity={light.fill} />
      <directionalLight position={[8, 1, 1]} intensity={light.fill} />
      <directionalLight position={[-6, -3, -6]} intensity={light.rim} />
      <Environment resolution={256} frames={1} environmentIntensity={light.reflections}>
        <color attach="background" args={["#3a3b40"]} />
        <Lightformer form="rect" intensity={2} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[9, 4, 1]} />
        <Lightformer form="rect" intensity={2.2} position={[-4, 2.5, 7]} rotation-y={Math.PI * 0.84} scale={[2.2, 7, 1]} />
        <Lightformer form="rect" intensity={2} position={[8, 2, 1.5]} rotation-y={-Math.PI / 2} scale={[2.5, 7, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[-7, 1, -4]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[8, 8, 1]} />
      </Environment>
      <Cubies state={state} turn={turn} view={view} gripRef={gripRef} />
      {hint && <Hint move={hint} />}
      {(onTurn || onSticker) && <Pointer onTurn={onTurn} onSticker={onSticker} gripRef={gripRef} />}
      <ContactShadows ref={softenEdges} position={[0, -2.15, 0]} opacity={light.shadow} scale={9} blur={3} far={3.4} resolution={256} />
      <Rig focus={focus} autoRotate={autoRotate} zoom={zoom} view={view} />
    </Canvas>
  );
}
