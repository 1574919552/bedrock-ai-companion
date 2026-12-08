// R3 连通性验证：游戏里 /connect localhost:3000 -> 本程序收到聊天 -> 回一条消息到聊天栏。
// 不含任何 API key，也不改伙伴代码。协议来自社区资料（见 docs/TEST-ROUNDS.md），字段名两种写法都兼容。
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT ?? 3000);
const wss = new WebSocketServer({ port: PORT });
console.log(`[bridge] 监听 ws://localhost:${PORT}  （游戏里输入 /connect localhost:${PORT}）`);

const send = (ws, msg) => ws.send(JSON.stringify(msg));
const command = (ws, commandLine) => send(ws, {
  header: { version: 1, requestId: randomUUID(), messagePurpose: "commandRequest", messageType: "commandRequest" },
  body: { version: 1, commandLine, origin: { type: "player" } },
});
const tell = (ws, text) => command(ws, `tellraw @a {"rawtext":[{"text":${JSON.stringify(text)}}]}`);

wss.on("connection", (ws, req) => {
  console.log(`[bridge] 游戏已连接 (${req.socket.remoteAddress})`);
  send(ws, { header: { version: 1, requestId: randomUUID(), messagePurpose: "subscribe", messageType: "commandRequest" }, body: { eventName: "PlayerMessage" } });
  tell(ws, "§a[bridge] 已连接，现在说一句话试试");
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
      if (type === "chat" && sender && sender !== "外部") tell(ws, `§b[bridge] 收到：${text}`);
    } else console.log("[bridge] 其他消息:", JSON.stringify(m).slice(0, 300));
  });
  ws.on("close", () => console.log("[bridge] 游戏已断开"));
});
