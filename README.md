# bedrock-ai-companion

研究 **我的世界基岩版** 的 AI 伙伴：自动建造、陪伴。基于官方 Script API（TypeScript）。

## 快速开始
```bash
npm install
npm run typecheck
npm run build            # 输出 packs/BP/scripts/main.js
COM_MOJANG=/path/to/com.mojang npm run deploy:dev
```
进入世界后（行为包需启用；Beta API 相关功能需开启"实验性"）：
```
/scriptevent ai:summon    召唤伙伴
/scriptevent ai:build     在身边建一个小屋（限速放置）
```

## 目录
- `src/` TypeScript 源码（`companion/` 伙伴，`build/` 建造）
- `packs/BP` `packs/RP` 行为包 / 资源包
- `docs/research.md` 调研与来源（含可信度标注）　`docs/architecture.md` 架构草案

## 状态
骨架阶段：已通过类型检查与打包，**尚未在游戏内验证**。详见 `docs/research.md` 第 4 节。
