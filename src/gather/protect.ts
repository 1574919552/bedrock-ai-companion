import { system, world } from "@minecraft/server";

// Blocks placed by the builder are never gathered. Kept in memory and in a world dynamic property (survives reloads).
const KEY = "ai:built", CAP = 30000;
const built = new Set<string>();
let saving = false;
const k = (x: number, y: number, z: number) => `${x},${y},${z}`;

try {
  const raw = world.getDynamicProperty(KEY);
  if (typeof raw === "string") for (const s of raw.split(";")) if (s) built.add(s);
} catch { /* property not readable yet: start empty */ }

function save() {
  if (saving) return;
  saving = true;
  system.runTimeout(() => {
    saving = false;
    let s = [...built].join(";");
    while (s.length > CAP) { const first = built.values().next().value as string; built.delete(first); s = [...built].join(";"); }
    try { world.setDynamicProperty(KEY, s); } catch { /* ignore */ }
  }, 60);
}

export function markBuilt(x: number, y: number, z: number) { built.add(k(x, y, z)); save(); }
export const isProtected = (x: number, y: number, z: number) => built.has(k(x, y, z));
