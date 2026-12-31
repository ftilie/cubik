import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Color, DoubleSide, InstancedMesh, MathUtils, Object3D, Vector3 } from "three";
import { sticker } from "@/theme/tokens";

const COUNT = 150;
const LIFE_MS = 3400;
const SHRINK_MS = 700;
/** How quickly the air slows a piece down, and how fast it then falls. */
const DRAG = 2.2;
const FALL = 2.3;
const COLORS = [sticker.U, sticker.R, sticker.F, sticker.D, sticker.L, sticker.B].map((c) => new Color(c));

interface Piece { velocity: Vector3; axis: Vector3; spin: number; sway: number; size: number; delay: number }

const between = MathUtils.randFloat;

/** Thrown up and outwards from inside the cube, so the pieces appear from behind its edges. */
const toss = (): Piece => {
  const angle = between(0, Math.PI * 2);
  const out = between(1.5, 8);
  return {
    velocity: new Vector3(Math.cos(angle) * out, between(4, 12), Math.sin(angle) * out),
    axis: new Vector3().randomDirection(),
    spin: between(4, 11) * (Math.random() < 0.5 ? -1 : 1),
    sway: between(0, Math.PI * 2),
    size: between(0.7, 1.2),
    delay: between(0, 140),
  };
};

interface Props {
  /** Changes to a new number each time there is something to celebrate. */
  id: number | null;
  view: string;
  /** Not null while a layer is turning. The celebration waits for it to finish. */
  animationRef: RefObject<unknown>;
  onStart: () => void;
}

/** A burst of confetti in the colours of the stickers. */
export function Celebration({ id, view, animationRef, onStart }: Props) {
  const mesh = useRef<InstancedMesh>(null);
  const seen = useRef<number | null>(null);
  const burst = useRef<{ pieces: Piece[]; elapsed: number } | null>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    COLORS.forEach((_, c) => {
      for (let i = c; i < COUNT; i += COLORS.length) mesh.current?.setColorAt(i, COLORS[c]);
    });
  }, []);

  useEffect(() => invalidate(), [id, invalidate]);

  // Confetti belongs to the page it was thrown on.
  useEffect(() => () => {
    burst.current = null;
    if (mesh.current) mesh.current.visible = false;
  }, [view]);

  useFrame((_, delta) => {
    if (!mesh.current) return;
    if (id !== null && id !== seen.current && animationRef.current === null) {
      seen.current = id;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        burst.current = { pieces: Array.from({ length: COUNT }, toss), elapsed: 0 };
        onStart();
      }
    }
    const active = burst.current;
    mesh.current.visible = active !== null;
    if (!active) return;
    active.elapsed += Math.min(delta * 1000, 64);
    active.pieces.forEach(({ velocity, axis, spin, sway, size, delay }, i) => {
      const ms = Math.max(0, active.elapsed - delay);
      const t = ms / 1000;
      const reach = (1 - Math.exp(-DRAG * t)) / DRAG;
      dummy.position.copy(velocity).multiplyScalar(reach);
      dummy.position.y -= FALL * (t - reach);
      dummy.position.x += Math.sin(sway + t * 3) * 0.12 * t;
      dummy.quaternion.setFromAxisAngle(axis, sway + spin * t);
      dummy.scale.setScalar(size * MathUtils.clamp((LIFE_MS - active.elapsed) / SHRINK_MS, 0, 1));
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (active.elapsed >= LIFE_MS) burst.current = null;
    invalidate();
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, COUNT]} visible={false} frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[0.15, 0.1]} />
      <meshStandardMaterial side={DoubleSide} roughness={0.6} />
    </instancedMesh>
  );
}
