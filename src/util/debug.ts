import { Player, system } from "@minecraft/server";

let enabled = true; // default ON during development; toggle: /scriptevent ai:debug on|off
const lastAt = new Map<string, number>();

export const setDebug = (on: boolean) => { enabled = on; };
export const isDebug = () => enabled;

/** Print a debug line to the player's chat. `key` throttles repeats (min `everyTicks` apart). */
export function dbg(p: Player, msg: string, key?: string, everyTicks = 100) {
  if (!enabled) return;
  if (key) {
    const now = system.currentTick;
    if (now - (lastAt.get(p.id + key) ?? -1e9) < everyTicks) return;
    lastAt.set(p.id + key, now);
  }
  p.sendMessage(`§8[dbg] ${msg}`);
}

export const errStr = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));
