import { Entity, Player, system } from "@minecraft/server";
import { pickLine, type LineKind } from "./lines";

const lastSay = new Map<string, number>(); // player id -> tick of the last line (avoid chat spam)

/** She says something in the chat (at most one line per second per player). */
export function say(p: Player, kind: LineKind) {
  const now = system.currentTick;
  if (now - (lastSay.get(p.id) ?? -100) < 20) return;
  lastSay.set(p.id, now);
  p.sendMessage(`§b[鲸鱼娘]§r ${pickLine(kind)}`);
}

/** Turn an entity property on for a while (the client plays the matching animation), then off again. */
function pulse(e: Entity, prop: string, ticks: number) {
  try { e.setProperty(prop, true); } catch { return; }
  system.runTimeout(() => { try { if (e.isValid) e.setProperty(prop, false); } catch { /* ignore */ } }, ticks);
}

/** Poke reaction: the model's own "戳！戳！" animation (1.8 s) and a heart. */
export function poke(e: Entity) {
  pulse(e, "ai:poke", 38);
  try { e.dimension.spawnParticle("minecraft:heart_particle", { x: e.location.x, y: e.location.y + 1.6, z: e.location.z }); } catch { /* ignore */ }
}

export function setSitting(e: Entity, on: boolean) {
  try { e.setProperty("ai:sitting", on); } catch { /* ignore */ }
}
