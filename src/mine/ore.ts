// Pure logic (no game imports): which blocks are ores, what they drop, and how deep to look for each. Unit-testable in plain Node.
import { diggable, dropFor } from "../gather/plan.ts";

export type OreKind = "coal" | "iron" | "copper" | "gold" | "redstone" | "lapis" | "diamond" | "emerald";
const ORE_RE = /^minecraft:(?:deepslate_)?(coal|iron|copper|gold|redstone|lapis|diamond|emerald)_ore$/;
const DROP: Record<OreKind, [string, number, number]> = {   // item, min, max (no Fortune)
  coal: ["minecraft:coal", 1, 1], iron: ["minecraft:raw_iron", 1, 1], copper: ["minecraft:raw_copper", 2, 5], gold: ["minecraft:raw_gold", 1, 1],
  redstone: ["minecraft:redstone", 4, 5], lapis: ["minecraft:lapis_lazuli", 4, 9], diamond: ["minecraft:diamond", 1, 1], emerald: ["minecraft:emerald", 1, 1],
};
/** Best feet level to branch-mine for each ore in the current overworld (1.18+); emerald only generates in mountains, so no good level. */
export const BEST_Y: Record<OreKind, number> = { diamond: -58, redstone: -58, gold: -16, lapis: 0, iron: 16, copper: 48, coal: 45, emerald: 100 };
export const ORE_KINDS = Object.keys(DROP) as OreKind[];

export const oreKind = (id: string): OreKind | null => (ORE_RE.exec(id)?.[1] as OreKind | undefined) ?? null;
export const isOre = (id: string) => oreKind(id) !== null;
/** Rock she may tunnel through: natural terrain, deepslate family, tuff, and ores. */
export const mineable = (id: string) => diggable(id) || isOre(id) || /^minecraft:(?:deepslate|tuff|calcite|dripstone_block)$/.test(id);

/** What breaking `id` by hand gives (rnd in [0,1) rolls the count of ores that drop several). null = nothing. */
export function blockDrop(id: string, rnd: () => number): { item: string; n: number } | null {
  const k = oreKind(id);
  if (k) { const [item, lo, hi] = DROP[k]; return { item, n: lo + Math.floor(rnd() * (hi - lo + 1)) }; }
  if (id === "minecraft:deepslate") return { item: "minecraft:cobbled_deepslate", n: 1 };
  const d = dropFor(id);
  return d && d !== "minecraft:wheat_seeds" ? { item: d, n: 1 } : null;
}
