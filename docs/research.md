# 调研笔记：基岩版 AI 伙伴 / 自动建造

> 可信度标注：**[官方]** Microsoft Learn / npm；**[社区]** 第三方文档或项目；**[未验证]** 需要你实机确认。

## 1. 技术路线

| 路线 | 做法 | 优点 | 缺点 |
|---|---|---|---|
| A. Script API 行为包（本仓库默认） | TypeScript → `@minecraft/server`，在游戏内运行 | 官方支持，客户端/服务器通用 | 沙箱，无法直接联网（客户端） |
| B. BDS + `@minecraft/server-net` | 在专用服务器上用 HTTP 调外部 LLM | 能接 LLM | 仅 Bedrock Dedicated Server；仍是实验性 Beta API |
| C. 外部机器人（`bedrock-protocol`） | 独立进程以"玩家"身份连入 | 不受沙箱限制 | 不是游戏内实体；协议随版本变动 |

推荐：**A 做游戏内行为 + B 接 LLM**（见 `docs/architecture.md`）。

## 2. 已核实的事实

- `@minecraft/server` npm 稳定版 `2.11.0`，beta `2.14.0-beta.1.27.0-preview.20`（2026-12-07 用 `npm view` 查询）[官方]
- `@minecraft/server-ui` 2.3.0；`@minecraft/vanilla-data` 1.26.60；`@minecraft/math` 2.4.1；`bedrock-protocol` 3.61.0 [官方 npm]
- `@minecraft/server-net` / `server-admin` 仍是 `1.0.0-beta.*`，`server-gametest` 为 pre-release，可能变更或移除 [官方]
- BDS 的脚本能力可通过 `@minecraft/server-net` 连接外部 Web 服务，属 Beta APIs 实验功能 [官方：scriptingservers]
- 脚本模块版本随 Minecraft 大版本递增，权威类型定义以 npm 包为准 [官方：scriptversioning]

## 3. 现有项目（可参考，未审计）

| 项目 | 类型 | 备注 |
|---|---|---|
| [inxomnyaa/PocketAI](https://github.com/inxomnyaa/pocketai) | PocketMine 插件 | A* 寻路参考；无建造 [社区] |
| [torzodmc/mineflayer-for-bedrock](https://github.com/torzodmc/mineflayer-for-bedrock) | 外部机器人 | 基于 bedrock-protocol [社区] |
| MineMind (CurseForge) | BDS 伙伴 Addon | 支持 OpenAI 兼容 API；**未见源码/许可证** |
| Companion Addon / RB AI Players (CurseForge) | 伙伴 Addon | 跟随/战斗/采集；闭源性质待确认 |
| AI Companion Fabric | Java 版 | 任务引擎 + Baritone 寻路，建造思路可借鉴；**Java 版，非基岩** |

⚠️ CurseForge 条目来自搜索结果摘要，我没有逐一打开核对许可证，复用代码前必须检查。

## 4. 未验证 / 待办

- [ ] `manifest.json` 中 `@minecraft/server` 依赖版本（现为 `2.0.0`）需对照你的游戏版本调整 [未验证]
- [ ] 跟随目前用"过远则传送"占位；原生寻路/导航 API 需查最新文档
- [ ] 自定义实体 `ai:companion`（行为/动画/模型）尚未创建
- [ ] 接 LLM 的蓝图生成与校验（见架构文档）
- [ ] 以上代码只做过类型检查和打包，**未在游戏内运行过**

## 5. 来源

- https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/
- https://learn.microsoft.com/en-us/minecraft/creator/documents/scriptingservers
- https://learn.microsoft.com/en-us/minecraft/creator/documents/scriptversioning
- https://learn.microsoft.com/minecraft/creator/scriptapi/mojang-gametest/mojang-gametest
- https://jaylydev.github.io/scriptapi-docs/latest （社区维护的 API 文档）
