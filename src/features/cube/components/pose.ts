import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from "three";

/** Where the cube is seen from: the rotation of the viewer around it, and the zoom (1 = default, larger is further). */
export interface Pose { turn: Quaternion; zoom: number }

/** Looking at the cube from a direction, with its top up. */
export function lookFrom(direction: readonly [number, number, number]): Pose {
  const camera = new PerspectiveCamera();
  camera.position.set(...direction);
  camera.lookAt(0, 0, 0);
  return { turn: camera.quaternion.clone(), zoom: 1 };
}

export function place(camera: PerspectiveCamera, { turn, zoom }: Pose, distance: number) {
  camera.quaternion.copy(turn);
  camera.position.set(0, 0, zoom * distance).applyQuaternion(turn);
}

export const poseOf = (camera: PerspectiveCamera, distance: number): Pose => ({
  turn: camera.quaternion.clone(),
  zoom: camera.position.length() / distance,
});

/** Part of the way from one pose to another, by the shortest turn there is. */
export const between = (from: Pose, to: Pose, k: number): Pose => ({
  turn: from.turn.clone().slerp(to.turn, k),
  zoom: MathUtils.lerp(from.zoom, to.zoom, k),
});

/** The nearest pose in which the cube stands level, as it does in `level`, whichever side is in front. */
export function straighten({ turn }: Pose, level: Pose): Pose {
  const { y, w } = turn.clone().multiply(level.turn.clone().invert());
  const around = Math.hypot(y, w) < 1e-6 ? new Quaternion() : new Quaternion(0, y, 0, w).normalize();
  return { turn: around.multiply(level.turn), zoom: 1 };
}

/** How far the cube turns between two poses, in radians. */
export const turnBetween = (from: Pose, to: Pose) => from.turn.angleTo(to.turn);

/** The cube's upright, as the viewer sees it. */
export const uprightOf = ({ turn }: Pose) => new Vector3(0, 1, 0).applyQuaternion(turn.clone().invert());
