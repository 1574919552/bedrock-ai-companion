// Command Code provider API (OpenAI-compatible chat completions). The key is read ONLY from the environment of this program; it is never sent to the game and never written to a file.
const BASE = process.env.CMD_BASE_URL ?? "https://api.commandcode.ai/provider/v1";
export const MODEL = process.env.CMD_MODEL ?? "deepseek/deepseek-v4-flash";
export const hasKey = () => Boolean(process.env.CMD_API_KEY);

export async function chat(messages, { timeoutMs = 30000 } = {}) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CMD_API_KEY}` },
    body: JSON.stringify({ model: MODEL, messages, temperature: 0.4, max_tokens: 300 }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200).replace(process.env.CMD_API_KEY ?? "\u0000", "***")}`);
  const j = await res.json();
  return j.choices?.[0]?.message?.content ?? "";
}
