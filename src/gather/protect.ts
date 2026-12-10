import { system, world } from "@minecraft/server";
import { addPoint, containsPoint, type Box } from "./boxes";

// Protected regions (see boxes.ts): bounding boxes around everything the builder or the player placed; she never gathers inside them.
const KEY = "ai:boxes";
let boxes: Box[] = [];
let saving = false;

try {
  const raw = world.getDynamicProperty(KEY);
  if (typeof raw === "string") boxes = (JSON.parse(raw) as number[][]).map(([x0, y0, z0, x1, y1, z1]) => ({ x0, y0, z0, x1, y1, z1 }));
} catch { boxes = []; }

function save() {
  if (saving) return;
  saving = true;
  system.runTimeout(() => {
    saving = false;
    try { world.setDynamicProperty(KEY, JSON.stringify(boxes.map((b) => [b.x0, b.y0, b.z0, b.x1, b.y1, b.z1]))); } catch { /* ignore */ }
  }, 60);
}

export function markBuilt(x: number, y: number, z: number) { if (addPoint(boxes, x, y, z)) save(); }
export const isProtected = (x: number, y: number, z: number) => containsPoint(boxes, x, y, z);

/** Blocks the player places by hand are protected as well. */
export function registerProtect() {
  world.afterEvents.playerPlaceBlock.subscribe((e) => markBuilt(e.block.x, e.block.y, e.block.z));
}
