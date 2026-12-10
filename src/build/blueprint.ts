// Pure logic (no game imports) so it can be unit-tested with plain Node.
// An LLM or a human produces a Blueprint (data); validateBlueprint() turns it into safe block writes.

export type Vec = [number, number, number];
export type Op =
  | { op: "set_block"; at: Vec; block: string }
  | { op: "fill"; from: Vec; to: Vec; block: string }
  | { op: "hollow_box"; from: Vec; to: Vec; block: string }
  | { op: "line"; from: Vec; to: Vec; block: string };
export interface Blueprint { name: string; ops: Op[] }
export interface BlockWrite { x: number; y: number; z: number; block: string }
export interface Limits { maxBlocks: number; maxAxis: number; maxOps: number }

export const DEFAULT_LIMITS: Limits = { maxBlocks: 5000, maxAxis: 48, maxOps: 200 };

/** Blocks an AI must never place. */
export const DENY_BLOCKS = new Set([
  "minecraft:command_block", "minecraft:chain_command_block", "minecraft:repeating_command_block",
  "minecraft:structure_block", "minecraft:structure_void", "minecraft:jigsaw", "minecraft:allow",
  "minecraft:deny", "minecraft:border_block", "minecraft:tnt", "minecraft:lava", "minecraft:flowing_lava",
  "minecraft:bedrock", "minecraft:water", "minecraft:flowing_water", "minecraft:fire", "minecraft:soul_fire", "minecraft:mob_spawner", "minecraft:monster_egg",
  "minecraft:barrier", "minecraft:end_portal", "minecraft:end_gateway", "minecraft:portal", "minecraft:light_block", "minecraft:moving_block",
]);

export type Result = { ok: true; writes: BlockWrite[] } | { ok: false; error: string };

const ID_RE = /^[a-z0-9_]+:[a-z0-9_]+$/;
const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const isVec = (v: unknown): v is Vec => Array.isArray(v) && v.length === 3 && v.every(isInt);

function checkBlock(id: unknown, known: (id: string) => boolean): string | null {
  if (typeof id !== "string" || !ID_RE.test(id)) return `bad block id: ${String(id)}`;
  if (DENY_BLOCKS.has(id)) return `blocked: ${id}`;
  if (!known(id)) return `unknown block: ${id}`;
  return null;
}

function* cells(a: Vec, b: Vec, mode: "fill" | "hollow" | "line"): Generator<Vec> {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  const [z0, z1] = [Math.min(a[2], b[2]), Math.max(a[2], b[2])];
  if (mode === "line") {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
    for (let i = 0; i <= n; i++) {
      const t = n === 0 ? 0 : i / n;
      yield [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
    }
    return;
  }
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    if (mode === "hollow" && x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) continue;
    yield [x, y, z];
  }
}

export function validateBlueprint(input: unknown, known: (id: string) => boolean, limits: Limits = DEFAULT_LIMITS): Result {
  if (typeof input !== "object" || input === null) return { ok: false, error: "blueprint must be an object" };
  const bp = input as Partial<Blueprint>;
  if (!Array.isArray(bp.ops) || bp.ops.length === 0) return { ok: false, error: "ops must be a non-empty array" };
  if (bp.ops.length > limits.maxOps) return { ok: false, error: `too many ops (>${limits.maxOps})` };

  const out = new Map<string, BlockWrite>(); // later ops override earlier ones
  let budget = limits.maxBlocks;
  for (const [i, raw] of bp.ops.entries()) {
    const op = raw as Record<string, unknown>;
    const tag = `op[${i}]`;
    const err = checkBlock(op?.block, known);
    if (err) return { ok: false, error: `${tag}: ${err}` };
    const block = op.block as string;

    let a: Vec, b: Vec, mode: "fill" | "hollow" | "line";
    if (op.op === "set_block") {
      if (!isVec(op.at)) return { ok: false, error: `${tag}: at must be [int,int,int]` };
      a = b = op.at; mode = "fill";
    } else if (op.op === "fill" || op.op === "hollow_box" || op.op === "line") {
      if (!isVec(op.from) || !isVec(op.to)) return { ok: false, error: `${tag}: from/to must be [int,int,int]` };
      a = op.from; b = op.to; mode = op.op === "fill" ? "fill" : op.op === "hollow_box" ? "hollow" : "line";
    } else return { ok: false, error: `${tag}: unknown op ${String(op?.op)}` };

    for (const v of [a, b]) for (const c of v) if (Math.abs(c) > limits.maxAxis) return { ok: false, error: `${tag}: coordinate out of range (±${limits.maxAxis})` };
    for (const c of cells(a, b, mode)) {
      if (--budget < 0) return { ok: false, error: `too many blocks (>${limits.maxBlocks})` };
      out.set(c.join(","), { x: c[0], y: c[1], z: c[2], block });
    }
  }
  return { ok: true, writes: [...out.values()] };
}
