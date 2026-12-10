// Pure logic (no game imports): one tick of her walking towards a spot. Unit-testable against a Snapshot world.
import { walkY, type Src, type V3 } from "../perception/grid.ts";

export const SPEED = 0.28;     // blocks per tick (~5.6 blocks/s)
export const ARRIVED = 0.4;
const RISE = 0.5;               // upward speed per tick when she has to get up onto something (a hop)

const len = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

/** Where she is after this tick, or null when she is already at `pos`. With `ground` she keeps her feet on the terrain (steps up/down) instead of cutting through it. */
export function moveStep(cur: V3, pos: V3, ground: boolean, src: Src, maxUp = 1): V3 | null {
  const d = len(cur, pos);
  if (d <= ARRIVED) return null;
  const f = SPEED / d, next = { x: cur.x + (pos.x - cur.x) * f, y: cur.y + (pos.y - cur.y) * f, z: cur.z + (pos.z - cur.z) * f };
  const flat = Math.hypot(pos.x - cur.x, pos.z - cur.z);
  if (!ground) return next;
  if (flat < ARRIVED) { next.y = cur.y + clamp(pos.y - cur.y, pos.y > cur.y ? RISE : 0.35); return next; }   // right above / below her spot: just move vertically
  const r = Math.round(cur.y), gy = walkY(src, Math.floor(next.x), Math.floor(next.z), r, maxUp);
  // look a little ahead: a step UP must start before she is over it (her body would be inside the block for a moment), a step down waits until she is past the edge
  const ax = next.x + ((pos.x - cur.x) / flat) * 1.0, az = next.z + ((pos.z - cur.z) / flat) * 1.0;
  const ga = walkY(src, Math.floor(ax), Math.floor(az), r, maxUp);
  const g = gy === null ? ga : ga === null ? gy : Math.max(gy, ga);
  if (g !== null) next.y = cur.y + clamp(g - cur.y, g > cur.y ? RISE : 0.35);
  if (gy !== null && gy - next.y > 0.15) { next.x = cur.x; next.z = cur.z; }   // the block in front is still higher than her feet: finish the climb on the spot before moving on
  return next;
}
