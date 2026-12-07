# bedrock-ai-companion

研究 **我的世界基岩版** 的 AI 伙伴：自动建造、陪伴。基于官方 Script API（TypeScript）。

## 快速开始
```bash
npm install
npm run typecheck
npm run build            # 输出 packs/BP/scripts/main.js
COM_MOJANG=/path/to/com.mojang npm run deploy:dev
```
进入世界后（启用行为包 + 实验性 **Beta APIs** + 作弊）用 `/scriptevent ai:<指令>`：

| 指令 | 作用 |
|---|---|
| `summon` / `dismiss` | 召唤 / 解散伙伴（SimulatedPlayer，复制你的皮肤） |
| `follow` / `stay` | 跟随 / 待命 |
| `build [house\|tower\|{json}]` | 建造示例或自定义 Blueprint JSON（校验 + 限速） |
| `cancel` / `undo` | 取消建造 / 撤销最近 3 次 |
| `status` / `debug on\|off` | 查看伙伴状态 / 开关聊天栏调试输出 |

实测步骤见 `docs/TESTING.md`。

## 目录
- `src/` TypeScript 源码（`companion/` 伙伴，`build/` 建造）
- `packs/BP` `packs/RP` 行为包 / 资源包
- `docs/STATUS.md` 进度　`ROADMAP.md` 路线图　`decisions.md` 决策　`api-notes.md` API 事实　`research.md` 调研　`architecture.md` 架构　`TESTING.md` 实测
- `test/` 纯逻辑单测（`npm test`）

## 状态
M1 阶段 1 代码已完成并通过类型检查、6 个单测与打包，**尚未在游戏内验证**。详见 `docs/STATUS.md`。
