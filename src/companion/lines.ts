// Pure logic (no game imports): what the companion says. Unit-testable in plain Node.
export type LineKind = "summon" | "follow" | "stay" | "poke" | "hurt" | "buildStart" | "buildEnd" | "gatherStart";

export const LINES: Record<LineKind, string[]> = {
  summon: ["我来啦！", "鲸鱼娘报到～"],
  follow: ["好～我跟着你。", "走吧走吧！"],
  stay: ["好，我在这里等你。", "那我先坐一会儿～"],
  poke: ["呀！别戳啦～", "戳戳戳…有事吗？", "在想什么呢？", "嘿嘿，我在这儿哦。"],
  hurt: ["疼疼疼！", "喂，别打我啦！", "呜哇！"],
  buildStart: ["我开始搭啦！", "交给我吧！"],
  gatherStart: ["材料不够，我去找找！", "等我去弄点材料～"],
  buildEnd: ["收工～", "搭好啦，看看满不满意？"],
};

export function pickLine(kind: LineKind, rnd: () => number = Math.random): string {
  const l = LINES[kind];
  return l[Math.min(l.length - 1, Math.floor(rnd() * l.length))];
}
