import { Dimension, Entity, EntityComponentTypes, EquipmentSlot, ItemStack, Player, Vector3, system } from "@minecraft/server";
import { dbg, errStr } from "../util/debug";
import { walkY } from "../perception/grid";
import { liveSrc } from "../perception/scan";

const SPEED = 0.28;  // blocks per tick while walking to the next spot (~5.6 blocks/s)
const ARRIVED = 0.4;

interface Goal { pos: Vector3; facing: Vector3; dim: Dimension; lastFacing?: string; ground?: boolean }
const goals = new Map<string, Goal>();   // entity id -> where she is walking to / standing while she works
const holding = new Map<string, string>();
const entities = new Map<string, Entity>();
const stunned = new Map<string, number>(); // entity id -> tick when the hit stun ends
let loop: number | undefined;

/** Level body direction (pitch 0) towards `to`: the whole model must never tilt, so we do not let the game derive a pitch from a facing point. */
const turn = (from: Vector3, to: Vector3) => ({ x: 0, y: (Math.atan2(-(to.x - from.x), to.z - from.z) * 180) / Math.PI });
const len = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const key = (v: Vector3) => `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}`;

function tick() {
  for (const [id, until] of stunned) {
    if (system.currentTick < until) continue;
    stunned.delete(id);
    try { entities.get(id)?.setProperty("ai:hurt", false); } catch { /* ignore */ }
  }
  for (const [id, g] of goals) {
    if (stunned.has(id)) continue; // flinching: stand still until the hit stun is over
    const e = entities.get(id);
    if (e && !e.isValid) entities.delete(id);
    if (!e?.isValid) { goals.delete(id); continue; }
    try {
      const cur = e.location, d = len(cur, g.pos);
      if (d > 24) { e.teleport(g.pos, { dimension: g.dim, rotation: turn(g.pos, g.facing) }); continue; }
      if (d > ARRIVED) {
        const f = SPEED / d, next = { x: cur.x + (g.pos.x - cur.x) * f, y: cur.y + (g.pos.y - cur.y) * f, z: cur.z + (g.pos.z - cur.z) * f };
        const flat = Math.hypot(g.pos.x - cur.x, g.pos.z - cur.z);
        if (g.ground && flat < ARRIVED) { // right above / below her spot (the stand was checked when it was chosen): just move vertically, whatever walkY says about the ground under her
          next.y = cur.y + Math.max(-0.35, Math.min(0.35, g.pos.y - cur.y));
        } else if (g.ground) { // follow the terrain instead of cutting through it: step up/down with the ground under her
          const gy = walkY(liveSrc(g.dim), Math.floor(next.x), Math.floor(next.z), Math.round(cur.y));
          if (gy !== null) next.y = cur.y + Math.max(-0.35, Math.min(0.35, gy - cur.y));
        }
        e.setProperty("ai:moving", true);
        e.teleport(next, { dimension: g.dim, rotation: turn(next, d > 1 ? g.pos : g.facing) }); // look where she walks, then at the work
        g.lastFacing = undefined;
      } else {
        e.setProperty("ai:moving", false);
        const fk = key(g.facing);
        if (g.lastFacing !== fk) { e.teleport(g.pos, { dimension: g.dim, rotation: turn(g.pos, g.facing) }); g.lastFacing = fk; }
      }
    } catch { /* entity unloaded for a moment */ }
  }
}

/** Put the block she is placing in her main hand ("" = empty). Needs a mob equippable slot; unverified for custom entities. */
function hold(p: Player, e: Entity, id: string) {
  if ((holding.get(e.id) ?? "") === id) return;
  holding.set(e.id, id);
  const item = id && id !== "minecraft:air" ? new ItemStack(id, 1) : undefined;
  try {
    const eq = e.getComponent(EntityComponentTypes.Equippable);
    const ok = eq?.setEquipment(EquipmentSlot.Mainhand, item);
    const back = eq?.getEquipment(EquipmentSlot.Mainhand)?.typeId;
    dbg(p, `hold ${id || "-"}: equippable=${eq ? "yes" : "no"} set=${String(ok)} back=${back ?? "none"}`);
    if (id && back !== id) e.runCommand(`replaceitem entity @s slot.weapon.mainhand 0 ${id} 1`);
  } catch (err) { dbg(p, `hold failed: ${errStr(err)}`); }
}

/** Walk to `stand` (or jump there when `snap`), face `target`, show the arm-swing animation. True once she is in place. */
export function workAt(p: Player, e: Entity, stand: Vector3, target: Vector3, holdId: string, snap = false, ground = false): boolean {
  entities.set(e.id, e);
  loop ??= system.runInterval(tick, 1);
  e.setProperty("ai:building", true);
  hold(p, e, holdId);
  const g: Goal = { pos: stand, facing: target, dim: p.dimension, ground };
  goals.set(e.id, g);
  if (snap) { e.teleport(stand, { dimension: g.dim, rotation: turn(stand, target) }); return true; }
  return !stunned.has(e.id) && len(e.location, stand) <= ARRIVED;
}

/** Hit stun: she flinches (hurt animation, knockback comes from the damage sensor) and pauses her work for `ticks`. */
export function stun(e: Entity, ticks = 12) {
  loop ??= system.runInterval(tick, 1);
  entities.set(e.id, e);
  stunned.set(e.id, system.currentTick + ticks);
  try { e.setProperty("ai:hurt", true); } catch { /* ignore */ }
}

export function isStunned(e: Entity): boolean { return stunned.has(e.id); }

export function endWork(p: Player, e: Entity) {
  goals.delete(e.id); entities.delete(e.id);
  try { e.setProperty("ai:building", false); e.setProperty("ai:moving", false); } catch { /* ignore */ }
  hold(p, e, "");
  holding.delete(e.id);
}
