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
| `summon` / `dismiss` | 召唤 / 解散伙伴（自定义实体 `ai:whale`，鲸鱼娘外观；右键切换跟随/待命） |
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
v0.3.5：伙伴为自定义实体（鲸鱼娘），会跟随、逐块建造（站墙外、踩泥土脚手架、手持方块、挥手臂）、无敌且有受击硬直，已在游戏内实测过外观、跟随、走路动画、手持方块；其余（受击硬直、爬下脚手架、生存材料检查）见 `docs/STATUS.md`，**未实测的以文档标注为准**。缺料后自己采集尚未做。

## 许可
- **代码**：PolyForm Noncommercial 1.0.0（见 `LICENSE`），仅限非商业使用；复制或分发时必须保留 `NOTICE` 里的作者署名（STURO）。
- **鲸鱼娘模型/贴图/动画**：CC BY-NC-SA 4.0，作者「你个人机CC」，署名见 `packs/RP/CREDITS.md`，同样仅限非商业使用。
- 两者分开授权，任何一方都不得用于商业用途。
