// R12/R13：游戏里 /connect localhost:3000 -> 聊天交给大模型（Command Code API，key 只从环境变量 CMD_API_KEY 读）
// -> 模型输出 JSON（只当数据）-> actions.mjs 白名单校验 -> 以玩家身份执行 /scriptevent ai:xxx。没有 key 时用 rules.mjs 的关键词规则。
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { asPlayer, parseReply, SYSTEM_PROMPT } from "./actions.mjs";
import { ruleReply } from "./rules.mjs";
import { chat, hasKey, MODEL } from "./llm.mjs";

const useLlm = hasKey() && process.env.BRIDGE_MODE !== "rules";
const history = new Map();   // player -> last turns
const WAKE = /鲸鱼|小鲸|^\s*[@＠]/;   // 只处理叫到她的话；BRIDGE_ALWAYS=1 时所有聊天都回应
const always = process.env.BRIDGE_ALWAYS === "1";

async function think(sender, text) {
  if (!useLlm) return ruleReply(text);
  const h = history.get(sender) ?? [];
  const msgs = [{ role: "system", content: SYSTEM_PROMPT }, ...h, { role: "user", content: text }];
  try {
    const out = await chat(msgs);
    h.push({ role: "user", content: text }, { role: "assistant", content: JSON.stringify({ say: parseReply(out).say, actions: [] }) });
    history.set(sender, h.slice(-6));
    return out;
  } catch (e) { console.log("[bridge] 模型出错，改用规则：", String(e.message ?? e)); return ruleReply(text); }
}

const PORT = Number(process.env.PORT ?? 3000);
const wss = new WebSocketServer({ port: PORT });
console.log(`[bridge] 监听 ws://localhost:${PORT}  （游戏里输入 /connect localhost:${PORT}）  模式：${useLlm ? `大模型 ${MODEL}` : "关键词规则（未设置 CMD_API_KEY）"}`);

const send = (ws, msg) => ws.send(JSON.stringify(msg));
const command = (ws, commandLine) => send(ws, {
  header: { version: 1, requestId: randomUUID(), messagePurpose: "commandRequest", messageType: "commandRequest" },
  body: { version: 1, commandLine, origin: { type: "player" } },
});
const tell = (ws, text) => command(ws, `tellraw @a {"rawtext":[{"text":${JSON.stringify(text)}}]}`);

async function handle(ws, sender, text) {
  const { say, commands } = parseReply(await think(sender, text));
  if (say) tell(ws, `§b[鲸鱼娘] §f${say.replace(/[§\n]/g, " ")}`);
  const who = sender.replace(/[^\w\u4e00-\u9fa5 .-]/g, "");
  for (const c of commands) { console.log(`[bridge] 执行：${c}`); command(ws, asPlayer(who, c)); }
}

wss.on("connection", (ws, req) => {
  console.log(`[bridge] 游戏已连接 (${req.socket.remoteAddress})`);
  send(ws, { header: { version: 1, requestId: randomUUID(), messagePurpose: "subscribe", messageType: "commandRequest" }, body: { eventName: "PlayerMessage" } });
  tell(ws, `§a[bridge] 已连接（${useLlm ? "大模型" : "规则"}模式）。说话时带上“鲸鱼”，例如：鲸鱼，最快速度挖5颗钻石`);
  ws.on("message", (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return console.log("[bridge] 非 JSON:", raw.toString().slice(0, 200)); }
    const purpose = m.header?.messagePurpose;
    if (purpose === "commandResponse") {
      if (m.body?.statusCode !== 0) console.log("[bridge] 命令返回:", JSON.stringify(m.body));
      return;
    }
    const b = m.body ?? {}, p = b.properties ?? b;                   // 两种字段写法：Message/Sender/MessageType 或 message/sender/type
    const text = p.Message ?? p.message, sender = p.Sender ?? p.sender, type = p.MessageType ?? p.type;
    if (m.header?.eventName === "PlayerMessage" || b.eventName === "PlayerMessage") {
      console.log(`[bridge] 收到聊天  发送者=${sender}  类型=${type}  内容=${text}`);
      if (type === "chat" && sender && sender !== "外部" && text && (always || WAKE.test(text))) handle(ws, sender, text);
    } else console.log("[bridge] 其他消息:", JSON.stringify(m).slice(0, 300));
  });
  ws.on("close", () => console.log("[bridge] 游戏已断开"));
});
