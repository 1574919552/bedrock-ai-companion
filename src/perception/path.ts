// Pure logic (no game imports): A* over the terrain she can walk (steps up to `maxUp`, drops up to 3, no water), for any Src.
import { pathClear, walkY, type Cell, type Src, type V3 } from "./grid.ts";

export interface PathOpts { maxUp?: number; maxNodes?: number; range?: number; goalRadius?: number }

class Heap {
  private a: Array<{ f: number; k: number }> = [];
  get size() { return this.a.length; }
  push(f: number, k: number) {
    const a = this.a; a.push({ f, k });
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop(): number {
    const a = this.a, top = a[0], last = a.pop() as { f: number; k: number };
    if (a.length > 0) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top.k;
  }
}

const STEPS: ReadonlyArray<readonly [number, number, number]> = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];

/** Cells (feet positions, block coords) from `from` (not included) to within `goalRadius` of `to`, or null when there is no way within the node budget. */
export function findPath(src0: Src, from: V3, to: V3, o: PathOpts = {}): V3[] | null {
  const maxUp = o.maxUp ?? 1, maxNodes = o.maxNodes ?? 1500, range = o.range ?? 40, goalR = o.goalRadius ?? 2;
  const memo = new Map<string, Cell | undefined>();
  const src: Src = (x, y, z) => { const k = `${x},${y},${z}`; if (memo.has(k)) return memo.get(k); const c = src0(x, y, z); memo.set(k, c); return c; };
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const h = (x: number, z: number) => { const dx = Math.abs(x - to.x), dz = Math.abs(z - to.z); return Math.max(dx, dz) + 0.42 * Math.min(dx, dz); };
  const g = new Map<string, number>(), prev = new Map<string, string>(), node = new Map<string, V3>();
  const sk = key(from.x, from.y, from.z);
  g.set(sk, 0); node.set(sk, { ...from });
  const open = new Heap(); open.push(h(from.x, from.z), 0);
  const ids: string[] = [sk]; open.pop(); open.push(h(from.x, from.z), 0);
  const closed = new Set<string>();
  let expanded = 0;
  while (open.size > 0 && expanded < maxNodes) {
    const id = ids[open.pop()], cur = node.get(id) as V3;
    if (closed.has(id)) continue;
    closed.add(id); expanded++;
    if (Math.hypot(cur.x - to.x, cur.z - to.z) <= goalR && Math.abs(cur.y - to.y) <= 2) {
      const out: V3[] = [];
      for (let k: string | undefined = id; k && k !== sk; k = prev.get(k)) out.push(node.get(k) as V3);
      return out.reverse();
    }
    for (const [dx, dz, cost] of STEPS) {
      const nx = cur.x + dx, nz = cur.z + dz;
      if (Math.abs(nx - from.x) > range || Math.abs(nz - from.z) > range) continue;
      const ny = walkY(src, nx, nz, cur.y, maxUp);
      if (ny === null) continue;
      if (dx !== 0 && dz !== 0 && (walkY(src, cur.x + dx, cur.z, cur.y, maxUp) === null || walkY(src, cur.x, cur.z + dz, cur.y, maxUp) === null)) continue;   // no cutting corners
      const dy = ny - cur.y, step = cost + (dy > 1 ? 2 + dy : Math.abs(dy) * 0.3);
      const nk = key(nx, ny, nz), ng = (g.get(id) as number) + step;
      if (ng >= (g.get(nk) ?? Infinity)) continue;
      g.set(nk, ng); prev.set(nk, id);
      if (!node.has(nk)) { node.set(nk, { x: nx, y: ny, z: nz }); ids.push(nk); }
      const idx = ids.indexOf(nk);
      open.push(ng + h(nx, nz), idx);
    }
  }
  return null;
}

/** Drop waypoints she does not need: keep a cell only when the straight walk from the last kept cell to the next one is not clear. */
export function smoothPath(src: Src, start: V3, path: V3[], maxUp = 1): V3[] {
  const out: V3[] = []; let from = start, i = 0;
  while (i < path.length) {
    let j = path.length - 1;
    while (j > i && !pathClear(src, from, path[j], maxUp)) j--;
    out.push(path[j]); from = path[j]; i = j + 1;
  }
  return out;
}
