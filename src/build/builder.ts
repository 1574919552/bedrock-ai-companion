import { system, Player, Vector3, BlockPermutation } from "@minecraft/server";

/** A blueprint is a list of relative block placements. An LLM can emit this JSON; validate before running. */
export interface Blueprint {
  name: string;
  blocks: { x: number; y: number; z: number; type: string }[];
}

const BLOCKS_PER_TICK = 20; // throttle so the server tick is not blocked
const MAX_BLOCKS = 5000;    // safety cap

export function buildHouse(w = 5, h = 4, d = 5, type = "minecraft:oak_planks"): Blueprint {
  const blocks: Blueprint["blocks"] = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) {
    const wall = x === 0 || x === w - 1 || z === 0 || z === d - 1 || y === 0 || y === h - 1;
    if (wall) blocks.push({ x, y, z, type });
  }
  return { name: "house", blocks };
}

export function runBlueprint(player: Player, origin: Vector3, bp: Blueprint) {
  if (bp.blocks.length > MAX_BLOCKS) return player.sendMessage("§cblueprint too large");
  const dim = player.dimension;
  let i = 0;
  const handle = system.runInterval(() => {
    for (let n = 0; n < BLOCKS_PER_TICK && i < bp.blocks.length; n++, i++) {
      const b = bp.blocks[i];
      const block = dim.getBlock({ x: origin.x + b.x, y: origin.y + b.y, z: origin.z + b.z });
      try { block?.setPermutation(BlockPermutation.resolve(b.type)); } catch { /* unloaded chunk / bad id */ }
    }
    if (i >= bp.blocks.length) { system.clearRun(handle); player.sendMessage(`§aBuilt ${bp.name}`); }
  }, 1);
}

export function registerBuilder() {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    if (ev.id !== "ai:build" || !(ev.sourceEntity instanceof Player)) return;
    const p = ev.sourceEntity;
    const o = { x: Math.floor(p.location.x) + 2, y: Math.floor(p.location.y), z: Math.floor(p.location.z) + 2 };
    runBlueprint(p, o, buildHouse());
  });
}
