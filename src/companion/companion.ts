import { GameMode, Player, Vector3, system, world } from "@minecraft/server";
import { SimulatedPlayer, getPlayerSkin, spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { dbg, errStr, isDebug, setDebug } from "../util/debug";

type Mode = "follow" | "stay";
interface Companion { bot: SimulatedPlayer; mode: Mode; resume?: Mode }

const NEAR = 4;          // stop approaching inside this distance
const TELEPORT_AT = 32;  // too far / other dimension -> teleport
const TICK = 10;

const companions = new Map<string, Companion>(); // ownerId -> companion

const dist = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function companionOf(p: Player): SimulatedPlayer | undefined {
  const c = companions.get(p.id);
  return c?.bot.isValid ? c.bot : undefined;
}

/** Send the companion to a location (e.g. the build site). Pauses following until the next follow command. */
export function sendTo(p: Player, loc: Vector3) {
  const c = companions.get(p.id);
  if (!c?.bot.isValid) return;
  c.resume ??= c.mode;
  c.mode = "stay";
  try {
    const r = c.bot.navigateToLocation(loc, 1);
    dbg(p, `sendTo ${fmt(loc)} fullPath=${r.isFullPath}`);
    c.bot.lookAtLocation(loc);
  } catch (e) { dbg(p, `sendTo failed: ${errStr(e)}`); }
}

/** Called when a job is over: go back to the mode the player had before (default follow). */
export function resumeAfterJob(p: Player) {
  const c = companions.get(p.id);
  if (!c) return;
  c.mode = c.resume ?? "follow";
  c.resume = undefined;
  dbg(p, `resume mode=${c.mode}`);
}

const fmt = (v: Vector3) => `${v.x.toFixed(0)},${v.y.toFixed(0)},${v.z.toFixed(0)}`;

function summon(p: Player) {
  dismiss(p, true);
  try {
    const bot = spawnSimulatedPlayer({ ...p.location, dimension: p.dimension }, "Companion", GameMode.Survival);
    try {
      const skin = getPlayerSkin(p);
      dbg(p, `skin: armSize=${String(skin.armSize)} pieces=${skin.personaPieces?.length ?? 0} color=${JSON.stringify(skin.skinColor)}`);
      bot.setSkin(skin);
      dbg(p, "skin: setSkin ok");
    } catch (e) { dbg(p, `skin copy failed: ${errStr(e)}`); }
    companions.set(p.id, { bot, mode: "follow" });
    p.sendMessage("§aCompanion summoned (following)");
  } catch (e) {
    p.sendMessage(`§cCannot spawn companion: ${String(e)}\n§7Enable Beta APIs in world experiments and the behavior pack.`);
  }
}

function dismiss(p: Player, silent = false) {
  const c = companions.get(p.id);
  if (!c) return silent ? undefined : p.sendMessage("§eNo companion");
  companions.delete(p.id);
  try { if (c.bot.isValid) c.bot.disconnect(); } catch { /* already gone */ }
  if (!silent) p.sendMessage("§eCompanion dismissed");
}

function status(p: Player) {
  const c = companions.get(p.id);
  if (!c) return p.sendMessage("§eno companion");
  const b = c.bot;
  p.sendMessage(`§7valid=${b.isValid} mode=${c.mode} resume=${c.resume ?? "-"} dist=${b.isValid ? dist(b.location, p.location).toFixed(1) : "?"} pos=${b.isValid ? fmt(b.location) : "?"}`);
}

function setMode(p: Player, mode: Mode) {
  const c = companions.get(p.id);
  if (!c?.bot.isValid) return p.sendMessage("§eSummon a companion first: /scriptevent ai:summon");
  c.mode = mode;
  if (mode === "stay") c.bot.stopMoving();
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

  system.runInterval(() => {
    for (const [ownerId, c] of companions) {
      const owner = world.getAllPlayers().find((pl) => pl.id === ownerId);
      if (!c.bot.isValid || !owner) { if (!c.bot.isValid) companions.delete(ownerId); continue; }
      if (c.mode !== "follow") continue;
      const far = c.bot.dimension.id !== owner.dimension.id || dist(c.bot.location, owner.location) > TELEPORT_AT;
      const d = dist(c.bot.location, owner.location);
      try {
        if (far) dbg(owner, `teleport (d=${d.toFixed(0)}) ok=${c.bot.tryTeleport(owner.location, { dimension: owner.dimension })}`, "tp");
        else if (d > NEAR) {
          const r = c.bot.navigateToEntity(owner, 1);
          dbg(owner, `follow d=${d.toFixed(1)} fullPath=${r.isFullPath}`, "nav", 60);
        }
      } catch (e) { dbg(owner, `follow error: ${errStr(e)}`, "err", 40); }
    }
  }, TICK);

  world.afterEvents.playerLeave.subscribe((e) => {
    const c = companions.get(e.playerId);
    companions.delete(e.playerId);
    try { if (c?.bot.isValid) c.bot.disconnect(); } catch { /* ignore */ }
  });
}
