import { Entity, Player, Vector3, system, world } from "@minecraft/server";
import { endWork, stun, workAt } from "./work";
import { emote, poke, say, setSitting } from "./interact";
import { FACES, type Emote } from "./emotes";
import { companionSpot, hoverSpot, stepToward, updateHeading, yawOf } from "./flight";
import { moveStep } from "./move";
import { farthestClear, feetCell, type V3 } from "../perception/grid";
import { findPath, smoothPath } from "../perception/path";
import { liveSrc } from "../perception/scan";
import { dbg, errStr, isDebug, setDebug } from "../util/debug";

export const COMPANION_TYPE = "ai:whale";
type Mode = "follow" | "stay";
interface Companion { entity: Entity; mode: Mode; resume?: Mode; stayAt?: number; lastPos?: Vector3; stuck?: number; flying?: boolean; flyHeading?: { x: number; z: number }; flyAt?: Vector3; hoverTicks?: number; hoverAt?: Vector3; posePreview?: boolean; assist?: boolean; path?: V3[]; pathGoal?: V3; pathTick?: number }

const TELEPORT_AT = 32; // too far / other dimension -> teleport next to the owner
const TICK = 20;
const JUMP = 3;           // she can hop up this many blocks (a script ability, the game has no such jump)
const ASSIST_FAR = 6.5;   // follow mode, she has stopped this far from the owner: she gets walking help (see the assist loop)
const STUCK_FAR = 8, STUCK_SECONDS = 5; // follow mode, owner this far away and she has not moved for this long -> she is stuck (pit, wall): bring her to the owner

const companions = new Map<string, Companion>(); // ownerId -> companion

/** The companion of a player. After a world reload the map is empty but her entity is still in the world: take it back (the closest one, extras are removed). */
function companionOf(p: Player): Companion | undefined {
  const known = companions.get(p.id);
  if (known?.entity.isValid) return known;
  try {
    const found = p.dimension.getEntities({ type: COMPANION_TYPE, location: p.location, closest: 1, maxDistance: 128 });
    if (found.length === 0) return undefined;
    const c: Companion = { entity: found[0], mode: "follow" };
    companions.set(p.id, c);
    applyMode(c, "follow");   // keep the entity and our record in agreement
    dbg(p, "adopted her entity after reload");
    return c;
  } catch { return undefined; }
}
const dist = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const fmt = (v: Vector3) => `${v.x.toFixed(0)},${v.y.toFixed(0)},${v.z.toFixed(0)}`;

/** The companion entity of a player (undefined if none). */
export function entityOf(p: Player): Entity | undefined {
  const c = companionOf(p);
  return c?.entity.isValid ? c.entity : undefined;
}

/** Apply a mode to the entity (the behavior pack toggles follow_owner via events). */
function applyMode(c: Companion, mode: Mode) {
  c.mode = mode;
  c.stayAt = mode === "stay" ? system.currentTick : undefined;
  c.entity.triggerEvent(mode === "follow" ? "ai:follow" : "ai:stay");
}

/** Send the companion to a location (e.g. the build site). Pauses following until the job ends. */
export function sendTo(p: Player, loc: Vector3) {
  const c = companionOf(p);
  if (!c?.entity.isValid) return;
  c.resume ??= c.mode;
  try {
    applyMode(c, "stay");
    c.entity.teleport(loc, { dimension: p.dimension });
    dbg(p, `sendTo ${fmt(loc)}`);
  } catch (e) { dbg(p, `sendTo failed: ${errStr(e)}`); }
}

/** A job (gather, mine) starts where she is: stop following so the owner-follow behaviour and the stuck detector cannot drag or teleport her to the owner mid-job. */
export function beginJob(p: Player) {
  const c = companionOf(p);
  if (!c?.entity.isValid) return;
  c.resume ??= c.mode;
  try { applyMode(c, "stay"); } catch { /* ignore */ }
}

/** While building: walk to `stand` (outside the walls, on the scaffold), face `target`, hold the block. True once she is in place. */
export function moveNear(p: Player, stand: Vector3, target: Vector3, holding = "", snap = false, ground = false): boolean {
  const c = companionOf(p);
  if (!c?.entity.isValid) return true; // no companion: do not block the build
  try { return workAt(p, c.entity, stand, target, holding, snap, ground); }
  catch (e) { dbg(p, `moveNear failed: ${errStr(e)}`, "mv", 5); return true; }
}

/** Called when a job is over: go back to the mode the player had before (default follow). */
/** Test: show (or stop showing) the flying pose on the ground, /scriptevent ai:pose fly|off. */
export function previewPose(p: Player, on: boolean) {
  const c = companionOf(p);
  if (!c?.entity.isValid) return;
  c.posePreview = on;
  try { c.entity.setProperty("ai:flying", on); c.flying = on; } catch { /* ignore */ }
}

export function resumeAfterJob(p: Player) {
  const c = companionOf(p);
  if (!c?.entity.isValid) return;
  endWork(p, c.entity);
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
  try { for (const old of p.dimension.getEntities({ type: COMPANION_TYPE })) old.remove(); } catch { /* ignore */ } // orphans left over from before a reload
  try {
    const entity = p.dimension.spawnEntity(COMPANION_TYPE, p.location);
    const tamed = entity.getComponent("minecraft:tameable")?.tame(p) ?? false;
    dbg(p, `spawned ${COMPANION_TYPE}, tame=${tamed}`);
    const c: Companion = { entity, mode: "follow" };
    companions.set(p.id, c);
    applyMode(c, "follow");
    say(p, "summon");
    emote(entity, "happy", 60);
  } catch (e) {
    p.sendMessage(`§cCannot spawn companion: ${errStr(e)}\n§7Make sure the behavior and resource packs are both enabled.`);
  }
}

function dismiss(p: Player, silent = false) {
  const c = companionOf(p);
  if (!c) return silent ? undefined : p.sendMessage("§eNo companion");
  companions.delete(p.id);
  removeEntity(c);
  if (!silent) p.sendMessage("§eCompanion dismissed");
}

function status(p: Player) {
  const c = companionOf(p);
  if (!c) return p.sendMessage("§eno companion");
  const e = c.entity;
  p.sendMessage(`§7valid=${e.isValid} mode=${c.mode} resume=${c.resume ?? "-"} dist=${e.isValid ? dist(e.location, p.location).toFixed(1) : "?"} pos=${e.isValid ? fmt(e.location) : "?"}`);
}

function setMode(p: Player, mode: Mode) {
  const c = companionOf(p);
  if (!c?.entity.isValid) return p.sendMessage("§eSummon a companion first: /scriptevent ai:summon");
  applyMode(c, mode);
  say(p, mode);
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
    else if (ev.id === "ai:emote") { // test faces: /scriptevent ai:emote happy|shy|surprised|angry|cheeky|neutral
      const k = ev.message.trim() as Emote, c = companionOf(p);
      if (c?.entity.isValid && k in FACES) emote(c.entity, k, 100); else p.sendMessage(`§eUsage: ai:emote ${Object.keys(FACES).join("|")}`);
    } else if (ev.id === "ai:mouth") { // test one mouth variant: /scriptevent ai:mouth 0..6
      const n = Number(ev.message), c = companionOf(p);
      if (c?.entity.isValid && Number.isInteger(n) && n >= 0 && n <= 6) c.entity.setProperty("ai:mouth", n); else p.sendMessage("§eUsage: ai:mouth 0..6");
    }
  });

  // Right-click the companion: toggle follow / stay.
  world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => {
    const c = companionOf(player);
    if (!c || c.entity.id !== target.id) return;
    poke(c.entity);
    emote(c.entity, player.isSneaking ? "cheeky" : "shy", 60);
    if (player.isSneaking) say(player, "poke"); // sneak + right-click: only a poke
    else setMode(player, c.mode === "follow" ? "stay" : "follow"); // right-click: toggle follow / stay
  });

  // Hit stun: a hit on the companion makes her flinch and pause for ~0.6 s (she takes no damage).
  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
    for (const c of companions.values()) {
      if (!c.entity.isValid || c.entity.id !== hitEntity.id) continue;
      stun(c.entity);
      emote(c.entity, "surprised", 15);
      system.runTimeout(() => { if (c.entity.isValid) emote(c.entity, "angry", 30); }, 15);
      if (damagingEntity instanceof Player) say(damagingEntity, "hurt");
    }
  });

  // Fallback: the follow_owner behavior can lose the owner, so teleport when too far.
  system.runInterval(() => {
    for (const [ownerId, c] of companions) {
      if (!c.entity.isValid) { companions.delete(ownerId); continue; }
      try { c.entity.getComponent("minecraft:health")?.resetToMaxValue(); } catch { /* ignore */ } // invulnerable: also refill health as a safety net
      // She sits down after a few seconds of waiting (not while a build job has her on "stay").
      setSitting(c.entity, c.mode === "stay" && !c.resume && c.stayAt !== undefined && system.currentTick - c.stayAt > 60);
      const owner = world.getAllPlayers().find((pl) => pl.id === ownerId);
      if (!owner || c.mode !== "follow") continue;
      const here = c.entity.location, d = dist(here, owner.location);
      const still = c.lastPos !== undefined && dist(here, c.lastPos) < 0.5;
      c.lastPos = here;
      c.stuck = still && d > STUCK_FAR && !c.resume ? (c.stuck ?? 0) + 1 : 0;
      if (!c.assist && still && d > ASSIST_FAR && !c.resume && !owner.isFlying && !owner.isGliding && owner.dimension.id === c.entity.dimension.id) {   // the vanilla follow gave up (a step, a low wall): walk her over the terrain ourselves, if there is a way
        const live = liveSrc(owner.dimension);
        const from = feetCell(live, here), reach = farthestClear(live, from, feetCell(live, owner.location), JUMP);
        const ok = Math.hypot(reach.x - from.x, reach.z - from.z) >= 1.5 || findPath(live, from, feetCell(live, owner.location), { maxUp: JUMP }) !== null;
        if (ok) { c.path = undefined; c.assist = true; dbg(owner, "assisted follow on", "assist", 5); }
      }
      const far = c.entity.dimension.id !== owner.dimension.id || d > TELEPORT_AT || c.stuck >= STUCK_SECONDS;
      if (!far) continue;
      c.stuck = 0;
      try {
        c.entity.teleport(owner.location, { dimension: owner.dimension });
        dbg(owner, "teleport to owner", "tp", 5);
      } catch (e) { dbg(owner, `teleport failed: ${errStr(e)}`, "err", 5); }
    }
  }, TICK);

  // If she dies anyway (it happened once: a fall), bring her back instead of leaving a corpse stuck in the death pose.
  world.afterEvents.entityDie.subscribe((ev) => {
    let id = "";
    try { id = ev.deadEntity.id; } catch { return; }
    for (const [ownerId, c] of [...companions]) {
      let mine = false;
      try { mine = c.entity.id === id; } catch { /* gone */ }
      if (!mine) continue;
      const owner = world.getAllPlayers().find((pl) => pl.id === ownerId);
      companions.delete(ownerId);
      if (owner) system.runTimeout(() => { summon(owner); system.runTimeout(() => owner.sendMessage("§b[鲸鱼娘] §f哎呀，摔了一跤…不过我没事啦，嘿嘿～"), 5); }, 10);
    }
  });

  // Assisted follow: the game's own follow behaviour cannot always get over steps and low walls. When she stands still far from the owner and a walkable way exists,
  // she walks it herself (feet on the terrain, steps up/down), until she is close again.
  system.runInterval(() => {
    for (const [ownerId, c] of companions) {
      if (!c.assist) continue;
      const owner = world.getAllPlayers().find((pl) => pl.id === ownerId);
      if (!owner || !c.entity.isValid || c.mode !== "follow" || c.resume || c.flying || owner.dimension.id !== c.entity.dimension.id) { c.assist = false; continue; }
      try {
        const here = c.entity.location, live = liveSrc(owner.dimension), goal = feetCell(live, owner.location);
        if (Math.hypot(goal.x + 0.5 - here.x, goal.z + 0.5 - here.z) < 3.2 || owner.isFlying || owner.isGliding) { c.assist = false; c.entity.setProperty("ai:moving", false); continue; }
        // straight line first; when it stops short of the owner (a wall in between) plan a way round with A* and follow its corners
        const hc = feetCell(live, here), reach = farthestClear(live, hc, goal, JUMP);
        let to: V3 = { x: reach.x, y: reach.y, z: reach.z };
        if (Math.hypot(goal.x - reach.x, goal.z - reach.z) > 3.5) {
          const now = system.currentTick;
          if (!c.path || !c.pathGoal || now - (c.pathTick ?? 0) > 60 || Math.hypot(goal.x - c.pathGoal.x, goal.z - c.pathGoal.z) > 3) {
            const p = findPath(live, hc, goal, { maxUp: JUMP });
            c.path = p ? smoothPath(live, hc, p, JUMP) : undefined; c.pathGoal = goal; c.pathTick = now;
            if (p) dbg(owner, `A* way round: ${c.path?.length} corners`, "path", 5);
          }
          while (c.path && c.path.length > 0 && Math.hypot(c.path[0].x + 0.5 - here.x, c.path[0].z + 0.5 - here.z) < 0.6 && Math.abs(c.path[0].y - here.y) < 1.2) c.path.shift();
          if (c.path && c.path.length > 0) { const w = c.path[0]; to = { x: w.x + 0.5, y: w.y, z: w.z + 0.5 }; }
        } else c.path = undefined;
        if (Math.hypot(to.x - here.x, to.z - here.z) < 0.5 && Math.abs(to.y - here.y) < 0.5) { c.assist = false; c.path = undefined; c.entity.setProperty("ai:moving", false); continue; }
        const next = moveStep(here, to, true, live, JUMP);
        if (!next) { c.assist = false; continue; }
        c.entity.setProperty("ai:moving", true);
        c.entity.teleport(next, { dimension: owner.dimension, rotation: { x: 0, y: yawOf({ x: to.x - next.x, y: 0, z: to.z - next.z }) } });
        c.lastPos = next;
      } catch { /* chunk not loaded for a moment */ }
    }
  }, 1);

  // The owner flies (or glides): she flies along beside them instead of falling behind on the ground (flying pose via ai:flying).
  system.runInterval(() => {
    for (const [ownerId, c] of companions) {
      if (!c.entity.isValid) continue;
      const owner = world.getAllPlayers().find((pl) => pl.id === ownerId);
      const fly = !!owner && c.mode === "follow" && !c.resume && (owner.isFlying || owner.isGliding) && owner.dimension.id === c.entity.dimension.id;
      try {
        if (c.posePreview) continue;                       // ai:pose is showing the flying pose on the ground
        if (c.flying !== fly) { c.entity.setProperty("ai:flying", fly); c.flying = fly; }
        if (!fly || !owner) { c.flyHeading = undefined; c.flyAt = undefined; c.hoverAt = undefined; c.hoverTicks = 0; continue; }
        const dir = owner.getViewDirection(), here = owner.location;
        const moved = c.flyAt ? Math.hypot(here.x - c.flyAt.x, here.z - c.flyAt.z) : 0;
        c.flyHeading = updateHeading(c.flyHeading, c.flyAt ? { x: here.x - c.flyAt.x, z: here.z - c.flyAt.z } : { x: 0, z: 0 }, dir);
        c.flyAt = here;
        if (moved >= 0.08) { c.hoverTicks = 0; c.hoverAt = undefined; } else c.hoverTicks = (c.hoverTicks ?? 0) + 1;
        if ((c.hoverTicks ?? 0) >= 15 && !c.hoverAt) c.hoverAt = hoverSpot(here, dir);   // the owner has stopped: she settles in front of where they are looking (and stays there while they look around)
        const h = { x: c.flyHeading.x, y: 0, z: c.flyHeading.z };
        const spot = c.hoverAt ?? companionSpot(here, h, 2, -2.5);   // flying: to the right and well ahead, inside the field of view
        const next = stepToward(c.entity.location, spot);
        const face = c.hoverAt ? { x: here.x - next.x, y: 0, z: here.z - next.z } : h;   // at rest she faces the owner
        c.entity.teleport(next, { dimension: owner.dimension, rotation: { x: 0, y: yawOf(face) } });
        c.entity.setProperty("ai:moving", false);
        c.lastPos = next;   // she is moving: not "stuck"
      } catch { /* chunk not loaded for a moment */ }
    }
  }, 1);

  // After the world (re)loads she is still there but our records are empty: take her back, so building and gathering can drive her.
  world.afterEvents.playerSpawn.subscribe((e) => { if (e.initialSpawn) system.runTimeout(() => { try { companionOf(e.player); } catch { /* left already */ } }, 40); });

  world.afterEvents.playerLeave.subscribe((e) => {
    removeEntity(companions.get(e.playerId));
    companions.delete(e.playerId);
  });
}
