import { Entity, EntityComponentTypes, EquipmentSlot, ItemStack, Player, Vector3, system, world } from "@minecraft/server";
import { dbg, errStr, isDebug, setDebug } from "../util/debug";

export const COMPANION_TYPE = "ai:whale";
type Mode = "follow" | "stay";
interface Companion { entity: Entity; mode: Mode; resume?: Mode }

const TELEPORT_AT = 32; // too far / other dimension -> teleport next to the owner
const TICK = 20;

const companions = new Map<string, Companion>(); // ownerId -> companion
const dist = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const fmt = (v: Vector3) => `${v.x.toFixed(0)},${v.y.toFixed(0)},${v.z.toFixed(0)}`;

/** Apply a mode to the entity (the behavior pack toggles follow_owner via events). */
function applyMode(c: Companion, mode: Mode) {
  c.mode = mode;
  c.entity.triggerEvent(mode === "follow" ? "ai:follow" : "ai:stay");
}

/** Send the companion to a location (e.g. the build site). Pauses following until the job ends. */
export function sendTo(p: Player, loc: Vector3) {
  const c = companions.get(p.id);
  if (!c?.entity.isValid) return;
  c.resume ??= c.mode;
  try {
    applyMode(c, "stay");
    c.entity.teleport(loc, { dimension: p.dimension });
    dbg(p, `sendTo ${fmt(loc)}`);
  } catch (e) { dbg(p, `sendTo failed: ${errStr(e)}`); }
}

let held = "";
/** Put the block she is placing in her main hand ("" = empty hand). Uses the mob equippable component (unverified for custom entities). */
function hold(e: Entity, id: string) {
  if (id === held) return;
  held = id;
  try {
    const eq = e.getComponent(EntityComponentTypes.Equippable);
    eq?.setEquipment(EquipmentSlot.Mainhand, id && id !== "minecraft:air" ? new ItemStack(id, 1) : undefined);
  } catch { /* not supported: she just builds with an empty hand */ }
}

/** While building: stand at `stand` (outside the walls, on the scaffold) facing `target`, with the arm-swing animation on. */
export function moveNear(p: Player, stand: Vector3, target: Vector3, holding = "") {
  const c = companions.get(p.id);
  if (!c?.entity.isValid) return;
  try {
    c.entity.setProperty("ai:building", true);
    hold(c.entity, holding);
    if (dist(c.entity.location, stand) > 0.8) c.entity.teleport(stand, { dimension: p.dimension, facingLocation: target });
    else c.entity.teleport(c.entity.location, { dimension: p.dimension, facingLocation: target });
  } catch (e) { dbg(p, `moveNear failed: ${errStr(e)}`, "mv", 5); }
}

/** Called when a job is over: go back to the mode the player had before (default follow). */
export function resumeAfterJob(p: Player) {
  const c = companions.get(p.id);
  if (!c?.entity.isValid) return;
  try { c.entity.setProperty("ai:building", false); } catch { /* ignore */ }
  held = ""; hold(c.entity, "");
  const mode = c.resume ?? "follow";
  c.resume = undefined;
  applyMode(c, mode);
  dbg(p, `resume mode=${mode}`);
}

function removeEntity(c?: Companion) {
  try { if (c?.entity.isValid) c.entity.remove(); } catch { /* already gone */ }
}

function summon(p: Player) {
  dismiss(p, true);
  try {
    const entity = p.dimension.spawnEntity(COMPANION_TYPE, p.location);
    const tamed = entity.getComponent("minecraft:tameable")?.tame(p) ?? false;
    dbg(p, `spawned ${COMPANION_TYPE}, tame=${tamed}`);
    const c: Companion = { entity, mode: "follow" };
    companions.set(p.id, c);
    applyMode(c, "follow");
    p.sendMessage("§aCompanion summoned (following)");
  } catch (e) {
    p.sendMessage(`§cCannot spawn companion: ${errStr(e)}\n§7Make sure the behavior and resource packs are both enabled.`);
  }
}

function dismiss(p: Player, silent = false) {
  const c = companions.get(p.id);
  if (!c) return silent ? undefined : p.sendMessage("§eNo companion");
  companions.delete(p.id);
  removeEntity(c);
  if (!silent) p.sendMessage("§eCompanion dismissed");
}

function status(p: Player) {
  const c = companions.get(p.id);
  if (!c) return p.sendMessage("§eno companion");
  const e = c.entity;
  p.sendMessage(`§7valid=${e.isValid} mode=${c.mode} resume=${c.resume ?? "-"} dist=${e.isValid ? dist(e.location, p.location).toFixed(1) : "?"} pos=${e.isValid ? fmt(e.location) : "?"}`);
}

function setMode(p: Player, mode: Mode) {
  const c = companions.get(p.id);
  if (!c?.entity.isValid) return p.sendMessage("§eSummon a companion first: /scriptevent ai:summon");
  applyMode(c, mode);
  p.sendMessage(mode === "follow" ? "§aCompanion follows you" : "§aCompanion stays");
}

export function registerCompanion() {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const p = ev.sourceEntity;
    if (!(p instanceof Player)) return;
    if (ev.id === "ai:summon") summon(p);
    else if (ev.id === "ai:dismiss") dismiss(p);
    else if (ev.id === "ai:follow") setMode(p, "follow");
    else if (ev.id === "ai:stay") setMode(p, "stay");
    else if (ev.id === "ai:debug") { setDebug(ev.message.trim() !== "off"); p.sendMessage(`debug ${isDebug() ? "on" : "off"}`); }
    else if (ev.id === "ai:status") status(p);
  });

  // Right-click the companion: toggle follow / stay.
  world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => {
    const c = companions.get(player.id);
    if (!c || c.entity.id !== target.id) return;
    setMode(player, c.mode === "follow" ? "stay" : "follow");
  });

  // Fallback: the follow_owner behavior can lose the owner, so teleport when too far.
  system.runInterval(() => {
    for (const [ownerId, c] of companions) {
      if (!c.entity.isValid) { companions.delete(ownerId); continue; }
      const owner = world.getAllPlayers().find((pl) => pl.id === ownerId);
      if (!owner || c.mode !== "follow") continue;
      const far = c.entity.dimension.id !== owner.dimension.id || dist(c.entity.location, owner.location) > TELEPORT_AT;
      if (!far) continue;
      try {
        c.entity.teleport(owner.location, { dimension: owner.dimension });
        dbg(owner, "teleport to owner", "tp", 5);
      } catch (e) { dbg(owner, `teleport failed: ${errStr(e)}`, "err", 5); }
    }
  }, TICK);

  world.afterEvents.playerLeave.subscribe((e) => {
    removeEntity(companions.get(e.playerId));
    companions.delete(e.playerId);
  });
}
