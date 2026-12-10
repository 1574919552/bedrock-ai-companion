// Offline stand-in for the model (no key, no network): a few keyword rules that produce the same JSON a model would.
const NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const count = (t) => { const m = t.match(/(\d+)/); if (m) return Number(m[1]); const c = t.match(/[一二两三四五六七八九十]/); return c ? NUM[c[0]] : undefined; };
const ORE = [["钻石", "diamond"], ["铁", "iron"], ["煤", "coal"], ["金", "gold"], ["红石", "redstone"], ["青金石", "lapis"], ["铜", "copper"]];

export function ruleReply(text) {
  const t = String(text);
  const done = (say, ...actions) => JSON.stringify({ say, actions });
  if (/停|取消|别挖|别建/.test(t)) return done("好的，停下啦", { action: "cancel" });
  if (/撤销|拆掉/.test(t)) return done("撤销啦", { action: "undo" });
  if (/继续建|接着建/.test(t)) return done("继续建～", { action: "build_resume" });
  if (/挖|矿/.test(t)) {
    const o = ORE.find(([k]) => t.includes(k));
    return done(o ? `去挖${o[0]}啦！` : "挖个矿道～", { action: "mine", ore: o ? o[1] : "tunnel", count: count(t), fast: /快/.test(t) });
  }
  if (/砍|木头|树/.test(t)) return done("去砍树！", { action: "gather", item: "log", count: count(t) ?? 16 });
  if (/石头|圆石/.test(t)) return done("去搬石头！", { action: "gather", item: "stone", count: count(t) ?? 32 });
  if (/塔/.test(t)) return done("盖塔！", { action: "build", what: "tower" });
  if (/小屋|木屋/.test(t)) return done("盖小屋！", { action: "build", what: "hut" });
  if (/房子|房/.test(t)) return done("盖房子！", { action: "build", what: "house" });
  if (/等|待着|别动/.test(t)) return done("好，我在这等你", { action: "stay" });
  if (/跟|过来|来/.test(t)) return done("来啦～", { action: "follow" });
  return done("嗯嗯，我在听～", { action: "emote", emote: "happy" });
}
