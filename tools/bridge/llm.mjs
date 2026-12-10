// Command Code provider API. The key is read ONLY from the environment of this program; it is never sent to the game and never written to a file.
// Tries the OpenAI-style /chat/completions first; if the model is not served there (HTTP 400/404), uses the Anthropic-style /messages.
const BASE = process.env.CMD_BASE_URL ?? "https://api.commandcode.ai/provider/v1";
export const MODEL = process.env.CMD_MODEL ?? "deepseek/deepseek-v4.1-flash";
export const hasKey = () => Boolean(process.env.CMD_API_KEY);
let style = "openai";   // remembered after the first fallback

const scrub = (s) => String(s).slice(0, 200).replaceAll(process.env.CMD_API_KEY ?? "\u0000", "***");
const post = (path, headers, body, timeoutMs) => fetch(`${BASE}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });

export async function chat(messages, { timeoutMs = 90000 } = {}) {
  const key = process.env.CMD_API_KEY;
  if (style === "openai") {
    const res = await post("/chat/completions", { Authorization: `Bearer ${key}` }, { model: MODEL, messages, temperature: 0.4, max_tokens: 3000 }, timeoutMs);
    if (res.ok) return (await res.json()).choices?.[0]?.message?.content ?? "";
    if (res.status !== 400 && res.status !== 404) throw new Error(`HTTP ${res.status} ${scrub(await res.text())}`);
    console.log("[bridge] 该模型不走 /chat/completions，改用 /messages");
    style = "anthropic";
  }
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
  const res = await post("/messages", { Authorization: `Bearer ${key}`, "x-api-key": key, "anthropic-version": "2023-06-01" },
    { model: MODEL, system, messages: messages.filter((m) => m.role !== "system"), max_tokens: 3000, temperature: 0.4 }, timeoutMs);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${scrub(await res.text())}`);
  return ((await res.json()).content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
}
