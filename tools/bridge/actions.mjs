// LLM output is DATA: parse -> validate against a whitelist -> clamp -> turn into fixed command strings. Nothing from the model is ever run as-is.
const ORES = ["coal", "iron", "copper", "gold", "redstone", "lapis", "diamond", "tunnel"];
const BEST_Y = { diamond: -58, redstone: -58, gold: -16, lapis: 0, iron: 16, copper: 48, coal: 45 };
const GATHER = ["log", "stone", "dirt", "sand"];
const BUILD = ["house", "hut", "tower"];
const EMOTES = ["neutral", "happy", "shy", "surprised", "angry", "cheeky"];
const clamp = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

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
  return { say, commands: list.map(toCommand).filter(Boolean) };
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
对应关系：“最快速度挖 5 颗钻石”=mine diamond count 5 fast true；“鱼骨挖矿法，挖个矿道”=mine tunnel（鱼骨法是默认方式）；“挖铁/挖煤”=mine iron/coal；“砍点树”=gather log。
只是聊天时 actions 为空数组。不确定或做不到的事，在 say 里说明，actions 留空。`;

/** Run a scriptevent as the player. The websocket request has body.version 1, so the game parses it with the LEGACY syntax: `execute <target> <x y z> <cmd>` (the "as ... run" form failed with "unexpected @a after as"). */
export const asPlayer = (name, cmd) => `execute @a[name="${String(name).replace(/[^\w\u4e00-\u9fa5 .-]/g, "")}"] ~ ~ ~ scriptevent ${cmd}`;
