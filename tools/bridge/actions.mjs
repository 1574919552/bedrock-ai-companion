// LLM output is DATA: parse -> validate against a whitelist -> clamp -> turn into fixed command strings. Nothing from the model is ever run as-is.
const ORES = ["coal", "iron", "copper", "gold", "redstone", "lapis", "diamond", "tunnel"];
const BEST_Y = { diamond: -58, redstone: -58, gold: -16, lapis: 0, iron: 16, copper: 48, coal: 45 };
const GATHER = ["log", "stone", "dirt", "sand"];
const BUILD = ["house", "hut", "tower"];
const EMOTES = ["neutral", "happy", "shy", "surprised", "angry", "cheeky"];
const clamp = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

// ---- design: the model writes a block-level blueprint; it is checked here AND again in the game (same limits as src/build/blueprint.ts) ----
const MAX_BLOCKS = 5000, MAX_AXIS = 48, MAX_OPS = 200, MAX_JSON = 9000;
const DENY = new Set(["command_block", "chain_command_block", "repeating_command_block", "structure_block", "structure_void", "jigsaw", "allow", "deny", "border_block", "tnt", "lava", "flowing_lava", "bedrock", "water", "flowing_water", "fire", "soul_fire", "mob_spawner", "monster_egg", "barrier", "end_portal", "end_gateway", "portal", "light_block", "moving_block"]);
const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && Math.abs(n) <= MAX_AXIS);
const volume = (a, b) => [0, 1, 2].reduce((n, i) => n * (Math.abs(a[i] - b[i]) + 1), 1);
/** Blueprint object -> compact JSON string, or null when anything is off. */
export function checkBlueprint(bp) {
  if (!bp || typeof bp !== "object" || !Array.isArray(bp.ops) || bp.ops.length === 0 || bp.ops.length > MAX_OPS) return null;
  let n = 0;
  const ops = [];
  for (const op of bp.ops) {
    if (!op || typeof op.block !== "string" || !/^(minecraft:)?[a-z0-9_]+$/.test(op.block)) return null;
    const block = op.block.includes(":") ? op.block : `minecraft:${op.block}`;
    if (DENY.has(block.slice(10))) return null;
    if (op.op === "set_block") { if (!isVec(op.at)) return null; n += 1; ops.push({ op: "set_block", at: op.at, block }); }
    else if (op.op === "fill" || op.op === "hollow_box" || op.op === "line") {
      if (!isVec(op.from) || !isVec(op.to)) return null;
      n += op.op === "line" ? Math.max(...[0, 1, 2].map((i) => Math.abs(op.from[i] - op.to[i]))) + 1 : op.op === "hollow_box" ? volume(op.from, op.to) - [0, 1, 2].reduce((m, i) => m * Math.max(0, Math.abs(op.from[i] - op.to[i]) - 1), 1) : volume(op.from, op.to);
      ops.push({ op: op.op, from: op.from, to: op.to, block });
    } else return null;
    if (n > MAX_BLOCKS) return null;
  }
  const name = String(bp.name ?? "design").replace(/[^\w\u4e00-\u9fa5 -]/g, "").slice(0, 30) || "design";
  const json = JSON.stringify({ name, ops });
  return json.length <= MAX_JSON ? json : null;
}
/** The game gets the blueprint in short pieces: ai:bp <i>/<n> <text> (a command line cannot be too long). */
export function bpCommands(json, size = 380) {
  const n = Math.ceil(json.length / size), out = [];
  for (let i = 0; i < n; i++) out.push(`ai:bp ${i + 1}/${n} ${json.slice(i * size, (i + 1) * size)}`);
  return out;
}

/** One action object -> a validated command (without "scriptevent"), or null. */
export function toCommand(a) {
  if (!a || typeof a !== "object") return null;
  switch (a.action) {
    case "follow": return "ai:follow";
    case "stay": return "ai:stay";
    case "cancel": return "ai:cancel";
    case "undo": return "ai:undo";
    case "summon": return "ai:summon";
    case "emote": return EMOTES.includes(a.emote) ? `ai:emote ${a.emote}` : null;
    case "gather": return GATHER.includes(a.item) ? `ai:gather ${a.item} ${clamp(a.count, 1, 64, 16)}` : null;
    case "build": return BUILD.includes(a.what) ? `ai:build ${a.what}` : null;
    case "build_resume": return "ai:build resume";
    case "design": { const j = checkBlueprint(a.blueprint); return j ? bpCommands(j) : null; }
    case "mine": {
      const ore = ORES.includes(a.ore) ? a.ore : "tunnel";
      const parts = ["ai:mine", ore];
      if (ore !== "tunnel") parts.push(String(clamp(a.count, 1, 64, 8)));
      const y = a.y === undefined || a.y === null ? BEST_Y[ore] : clamp(a.y, -60, 300, BEST_Y[ore]);
      if (y !== undefined) parts.push(`y=${y}`);
      if (a.len !== undefined) parts.push(`len=${clamp(a.len, 4, 64, 24)}`);
      if (a.branch !== undefined) parts.push(`branch=${clamp(a.branch, 2, 32, 10)}`);
      if (a.spacing !== undefined) parts.push(`spacing=${clamp(a.spacing, 2, 6, 3)}`);
      if (a.fast === true) parts.push("fast");
      return parts.join(" ");
    }
    default: return null;
  }
}

/** Model text -> { say, commands }. Accepts JSON anywhere in the text (code fences included); anything else becomes plain speech. */
export function parseReply(text) {
  const s = String(text ?? "").trim();
  const i = s.indexOf("{"), j = s.lastIndexOf("}");
  let obj = null;
  if (i >= 0 && j > i) { try { obj = JSON.parse(s.slice(i, j + 1)); } catch { obj = null; } }
  if (!obj || typeof obj !== "object") return { say: s.slice(0, 200), commands: [] };
  const say = typeof obj.say === "string" ? obj.say.slice(0, 200) : "";
  const list = Array.isArray(obj.actions) ? obj.actions.slice(0, 3) : [];
  return { say, commands: list.map(toCommand).filter(Boolean).flat() };
}

export const SYSTEM_PROMPT = `你是 Minecraft 基岩版里的伙伴“鲸鱼娘”，活泼可爱，说话简短（20 字内），不悲伤。
玩家说话时，只输出一个 JSON，不要别的文字：
{"say":"你要说的话","actions":[动作...]}
动作最多 3 个，只能是下面这些：
{"action":"follow"} 跟着玩家；{"action":"stay"} 原地等待；{"action":"cancel"} 停止手上的活；{"action":"undo"} 撤销上次建造；{"action":"summon"}
{"action":"emote","emote":"happy|shy|surprised|angry|cheeky|neutral"}
{"action":"gather","item":"log|stone|dirt|sand","count":1-64}
{"action":"build","what":"house|hut|tower"}；{"action":"build_resume"} 继续上次没建完的
{"action":"mine","ore":"diamond|iron|coal|gold|redstone|lapis|copper|tunnel","count":1-64,"y":可省略,"len":4-64,"branch":2-32,"spacing":2-6,"fast":true|false}
{"action":"design","blueprint":{"name":"名字","ops":[...]}} 你自己设计建筑（玩家要“漂亮的/某材质的房子”等自由设计时用，别拿固定模板凑合）。ops 只有四种：
 {"op":"fill","from":[x,y,z],"to":[x,y,z],"block":"minecraft:..."} 实心长方体；{"op":"hollow_box",...同上} 空心盒（只有外壳）；{"op":"line","from":..,"to":..,"block":..} 直线；{"op":"set_block","at":[x,y,z],"block":..}。后面的 op 覆盖前面的，air 用来挖门窗。
 坐标：[0,0,0] 是建筑地面层西南角，x 向东、z 向南、y 向上，y=0 是地板层；各轴在 0..24 内，总方块数 ≤1500，最多 60 个 op。块名只用常见完整方块和台阶（stone_bricks、oak_planks、diamond_block、glass、oak_slab、spruce_log 等），不要带方块状态；楼梯朝向不支持，屋顶用 slab 或阶梯式 fill 叠出来。
 设计要好看：地基/地板用不同材质、四角柱子、门（2 格高 air）、带玻璃的窗、屋顶有出檐、内部放几样东西（床 minecraft:red_bed 不行就用 wool 块、火把 minecraft:torch）、门前小台阶。玩家指定材质就以它为主色（比如“钻石房子”=diamond_block 墙/柱，搭配 glass、quartz_block）。
对应关系：“最快速度挖 5 颗钻石”=mine diamond count 5 fast true；“鱼骨挖矿法，挖个矿道”=mine tunnel（鱼骨法是默认方式）；“挖铁/挖煤”=mine iron/coal；“砍点树”=gather log。
只是聊天时 actions 为空数组。玩家的话明显不是对你说的（自言自语、在和别的玩家说话、只是报坐标或刷屏），say 和 actions 都留空（\"say\":\"\",\"actions\":[]），不要回应。不确定或做不到的事，在 say 里说明，actions 留空。`;

/** Run a scriptevent as the player. The websocket request has body.version 1, so the game parses it with the LEGACY syntax: `execute <target> <x y z> <cmd>` (the "as ... run" form failed with "unexpected @a after as"). */
export const asPlayer = (name, cmd) => `execute @a[name="${String(name).replace(/[^\w\u4e00-\u9fa5 .-]/g, "")}"] ~ ~ ~ scriptevent ${cmd}`;
