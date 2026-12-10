// Pure logic: where she hovers when the owner flies. Unit-testable in plain Node.
export interface P3 { x: number; y: number; z: number }

/** A spot beside the owner (to their right, a little behind), at their height. `dir` = the owner's view direction. */
export function companionSpot(owner: P3, dir: P3, side = 2, back = 0.5): P3 {
  const len = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / len, fz = dir.z / len;
  return { x: owner.x + -fz * side - fx * back, y: owner.y, z: owner.z + fx * side - fz * back };
}

/** One tween step towards `to`: eases in, never faster than `max` blocks per tick, stops when close. */
export function stepToward(from: P3, to: P3, max = 0.8, ease = 0.25): P3 {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, d = Math.hypot(dx, dy, dz);
  if (d < 0.05) return to;
  const f = Math.min(max, d * ease) / d;
  return { x: from.x + dx * f, y: from.y + dy * f, z: from.z + dz * f };
}

/** Yaw (degrees) of a view direction, as Minecraft counts it (0 = +z). */
export const yawOf = (dir: P3) => (Math.atan2(-dir.x, dir.z) * 180) / Math.PI;

/** Direction she keeps her side of the owner by. Starts as the view direction when the flight begins, then follows the way the owner actually MOVES;
 *  while the owner hovers and only turns their head it stays put, so she does not swing around them (and out of sight in first person). */
export function updateHeading(prev: { x: number; z: number } | undefined, moved: { x: number; z: number }, view: { x: number; z: number }, minSpeed = 0.08, blend = 0.25) {
  const norm = (v: { x: number; z: number }) => { const l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l }; };
  if (!prev) return norm(view);
  if (Math.hypot(moved.x, moved.z) < minSpeed) return prev;
  const m = norm(moved);
  return norm({ x: prev.x + (m.x - prev.x) * blend, z: prev.z + (m.z - prev.z) * blend });
}

/** Where she waits when the owner hovers: straight ahead of their view, `dist` blocks away (big on screen, not at the edge). */
export function hoverSpot(owner: P3, view: P3, dist = 3): P3 {
  const len = Math.hypot(view.x, view.z) || 1;
  return { x: owner.x + (view.x / len) * dist, y: owner.y, z: owner.z + (view.z / len) * dist };
}
