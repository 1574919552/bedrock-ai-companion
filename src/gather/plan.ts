// Pure logic (no game imports): what she has to gather for the missing materials. Unit-testable in plain Node.
export const PLANKS = "minecraft:oak_planks";
export const SLAB = "minecraft:oak_slab";
export const COBBLE = "minecraft:cobblestone";
export const DIRT = "minecraft:dirt";
export const SAND = "minecraft:sand";

export interface GatherPlan {
  logs: number;                       // log blocks to chop (any wood type; she "crafts" the planks, 1 log = 4 planks)
  stone: number;                      // stone-type blocks to mine (each gives 1 cobblestone)
  dirt: number;                       // dirt / grass blocks to dig
  sand: number;                       // sand blocks to dig
  give: Map<string, number>;          // items that end up in the owner's inventory after gathering (incl. crafted leftovers)
  unsupported: Map<string, number>;   // still has to come from the player (glass, doors ...)
}

const planksFor = (slabs: number) => Math.ceil(slabs / 2);   // 1 plank = 2 slabs

/** Turn "missing items" into gathering work. */
export function planGather(lack: Map<string, number>): GatherPlan {
  const give = new Map<string, number>(), unsupported = new Map<string, number>();
  let planks = 0, stone = 0, dirt = 0, sand = 0;
  for (const [id, n] of lack) {
    if (id === PLANKS) planks += n;
    else if (id === SLAB) planks += planksFor(n);
    else if (id === COBBLE) stone += n;
    else if (id === DIRT) dirt += n;
    else if (id === SAND) sand += n;
    else unsupported.set(id, n);
  }
  const logs = Math.ceil(planks / 4);
  const slabs = lack.get(SLAB) ?? 0;
  if (planks > 0) {
    const extra = logs * 4 - planks;            // planks left over from the last log
    if (slabs > 0) give.set(SLAB, slabs);
    const wantPlanks = lack.get(PLANKS) ?? 0;
    if (wantPlanks + extra > 0) give.set(PLANKS, wantPlanks + extra);
  }
  if (stone > 0) give.set(COBBLE, stone);
  if (dirt > 0) give.set(DIRT, dirt);
  if (sand > 0) give.set(SAND, sand);
  return { logs, stone, dirt, sand, give, unsupported };
}

export const isLog = (id: string) => /^minecraft:(?:oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry)_log$/.test(id);
const STONE = new Set(["minecraft:stone", "minecraft:andesite", "minecraft:diorite", "minecraft:granite"]);
/** Blocks that drop cobblestone-equivalent material for the build (stone family counts as 1 cobblestone each). */
export const isStone = (id: string) => STONE.has(id);
export const isDirt = (id: string) => id === "minecraft:dirt" || id === "minecraft:grass_block";
export const isSand = (id: string) => id === "minecraft:sand";
export const hasWork = (p: GatherPlan) => p.logs > 0 || p.stone > 0 || p.dirt > 0 || p.sand > 0;

/** What breaking a block by hand puts in her pouch (null = nothing, e.g. leaves). Used for blocks that merely stand in the way. */
export function dropFor(id: string): string | null {
  if (id === "minecraft:grass_block" || id === "minecraft:dirt_with_roots" || id === "minecraft:podzol" || id === "minecraft:mycelium") return "minecraft:dirt";
  if (id === "minecraft:stone") return "minecraft:cobblestone";
  if (/tallgrass|short_grass|tall_grass|double_plant/.test(id)) return "minecraft:wheat_seeds"; // like vanilla: seeds now and then (the caller rolls the chance)
  if (/leaves|glass|ice|bedrock|barrier|portal|fern|vine|snow_layer/.test(id)) return null;
  return id;
}

/** Blocks she may dig out of the way (natural terrain only; never planks, glass, doors, cobblestone walls ...). */
export const diggable = (id: string) => /^minecraft:(?:dirt|grass_block|coarse_dirt|podzol|sand|red_sand|gravel|clay|snow|snow_layer|stone|andesite|diorite|granite|sandstone|\w+_leaves|short_grass|tallgrass|fern|vine)$/.test(id);
