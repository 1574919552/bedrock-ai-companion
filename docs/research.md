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

## 3. 现有项目（2026-12-07 核实：许可证/星数/最后提交来自 GitHub API；功能来自各自 README）

### 最值得参考（Bedrock Script API）
| 项目 | 许可证 | 最后提交 | 参考点 |
|---|---|---|---|
| [shofawi/Adaptation_AI_Players](https://github.com/shofawi/Adaptation_AI_Players) | **GPL-3.0** | 2026-11-30 | 用 `SimulatedPlayer` 做最多 6 个伙伴：跟随、护卫、协助砍树/挖矿、世界记忆；**单机/局域网可跑**，需 1.26.1+ 与 Beta APIs，Realms 不行。伙伴方案首选参考 |
| [mozico-565/Minecraft-AI-Builder](https://github.com/mozico-565/Minecraft-AI-Builder) | **MIT** | 2026-10-01 | 建造方案首选参考：LLM 只能调用已注册、带 schema 校验的工具，不能执行原始命令；Blueprint 操作集（fill/walls/roof/mirror…）、撤销、预览、风险分级、每 tick 限量写入。分单机离线包与 BDS 联网包 |
| [Alexsander532/Minecraft-Building-Portfolio](https://github.com/Alexsander532/Minecraft-Building-Portfolio) | 无 | 2026-11-19 | NPC 人格 + Node 后端调 OpenAI；**无许可证，只可看思路，不可复制代码** |

### Numen（言出法随）— Java 版，思路最值得借鉴
[Dwinovo/minecraft-numen](https://github.com/Dwinovo/minecraft-numen)：**LGPL-3.0**，671 star，最后提交 2026-12-07，Java，Fabric/Forge/NeoForge 模组；**README 未提及基岩版，代码不能直接用**。来源：B 站视频简介（截图）+ 仓库 README（已读）。
- 架构三层：Minecraft（智能体操纵真实玩家）→ 原子动作 Lua API（感知/移动/挖掘/建造/交互，插件可扩展）→ LLM 写沙箱 Lua 程序，一次调用连续完成数十步
- 外接大脑：整体作为 **MCP 服务器**，可被 Claude Code/Codex/Cursor 等驱动，用订阅额度而非 API 计费
- 其他：人设、皮肤 png、语音输入输出、联系人/群、API key 只存本地、联机服每人用自己的 key
- 借鉴点（只借思路）：①"原子动作 + 一次调用多步"的动作 API 设计；②MCP 外接大脑，正好对应我们 M3 的本机桥接；③key 只在本地

### 其他参考
| 项目 | 许可证 | 备注 |
|---|---|---|
| [PrismarineJS/bedrock-protocol](https://github.com/PrismarineJS/bedrock-protocol) | MIT | 外部机器人路线的协议库，持续维护 |
| [mindcraft-bots/mindcraft](https://github.com/mindcraft-bots/mindcraft) | MIT | **Java 版**，LLM + Mineflayer 伙伴，6k star，提示词与任务设计可借鉴 |
| [MineDojo/Voyager](https://github.com/MineDojo/Voyager) | MIT | **Java 版**，技能库/自动课程思想；最后提交 2024-04，已不活跃 |
| [Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples) | NOASSERTION（Mojang 自有条款） | 官方原版实体/行为 JSON，做自定义实体时对照；使用前读其 LICENSE |
| [Mojang/minecraft-scripting-libraries](https://github.com/Mojang/minecraft-scripting-libraries) | MIT | 官方脚本库 |
| [Bedrock-OSS/bedrock-wiki](https://github.com/Bedrock-OSS/bedrock-wiki) / wiki.bedrock.dev | 无（站点内容） | 社区最全教程（含 script-net 页） |
| [inxomnyaa/PocketAI](https://github.com/inxomnyaa/pocketai) | GPL-3.0 | **已归档**（2019），PHP，仅 A* 思路 |

### 不建议依赖
mineflayer-for-bedrock、MrMirhan/minecraft-mcp-server 在 GitHub 搜索中未检索到元数据，**状态未验证**；deepsurapuri/minecarft、parisid/minecraft-ai-architect、raydendejesus/minecraft-ai 等为 0 星个人项目，质量未审计；MineMind / Companion Addon / RB AI Players 为 CurseForge 条目，未找到源码仓库。

### 许可证提醒
Adaptation_AI_Players 是 **GPL-3.0**：把它的代码拷进本仓库，本仓库就必须以 GPLv3 发布。只借鉴思路/架构则无此约束。MIT 项目可复用，但需保留版权声明。

## 3b. 全自动"采集 + 建造"现成方案调研（2026-12-07，来源：GitHub API 元数据 + README 已读）

**结论：基岩版没有"开箱即用、同时带 LLM 蓝图建造"的完整方案，但有 2 个已做出"采集→合成→建房"的自主 SimulatedPlayer 项目，思路可直接借鉴，其中一个 MIT 可复用代码。**

| 项目 | 许可证 | 状态 | 做到了什么 | 怎么用 |
|---|---|---|---|---|
| [jaaridar/autonomous-mc-bot](https://github.com/jaaridar/autonomous-mc-bot)（Verdant Bot） | **MIT** | 2026-11，0 星，实验性，1.21.114 Windows 实测 | 采矿/砍树/合成/熔炼/觅食/防御/逃生/探索、持久记忆、夜间躲避、死亡找回、掉落物拾取；挖掘拒绝岩浆/水邻接；不凭空造物；3 次脚本错误熔断。**无建造** | MIT：可复用并保留版权声明。用 GameTest 宿主结构（`host.mcstructure`）生成假人；README 称 1.21.114，新版需自测 |
| [brandendm/BedrockSyntheticPlayer](https://github.com/brandendm/BedrockSyntheticPlayer) | **无许可证（保留所有权利）** | 2026-10，0 星，未完成，BDS 1.26.51 | 目标链：砍 3 木→合成工作台/镐→找石头/下挖→挖 8 圆石→合成石镐→**建 5×5 木屋**（选最平地点、从中间建、先备齐材料再放第一块、地点存档可续建）。自写 A*（`runJob` 分帧、拉直路径、跳坑、绕树冠、开关门）+ 拟人运动；记住看到的树；掉落物靠走过去拾取 | **只读思路，不可拷代码**。它跑在**本机 BDS**（客户端连 127.0.0.1），脚本通过 HTTP 把事件交给本机"大脑" |
| shofawi/Adaptation_AI_Players | GPL-3.0 | 2026-11-30 | 跟随时协助砍树/挖矿、世界记忆、故障保护（看门狗/熔断/安全传送）；README 写明离线版可改为 server-net 接 LLM | 只借鉴架构（模块：Navigation / MiningAndWork / FailsafeManager / AutonomousBrain） |
| RAZKOM/BedrockBot | NOASSERTION | 2026-12-07 | bedrock-protocol 外部客户端，`!gather` 砍树、`!mine` 挖矿、寻路 | 外部机器人路线参考；许可证不明 |
| [PrismarineJS/mineflayer](https://github.com/PrismarineJS/mineflayer) + pathfinder + builder | MIT | 活跃 | **Java 版**成熟生态：寻路、按蓝图**生存模式**放置 | 只借鉴思路（协议不同，不能用于基岩） |
| [cabaletta/baritone](https://github.com/cabaletta/baritone) | LGPL-3.0 | 活跃，9.4k 星 | Java 版：挖/建/搭桥/垫柱的寻路规划；Autobuild 模组基于它：**对比背包与 schematic 方块数→缺料就先挖→再建** | 材料清单→采集→建造的流程值得借鉴 |
| CurseForge：Auto Companions / Understudy / BoFakePlayer | 闭源 | — | 区域挖矿机器人、伐木机器人；`navigate` 指令（长距离需分段路点） | 无源码，只看功能 |

### 对我们最重要的几条经验
1. **SimulatedPlayer 自带导航只适合短距离**：长途要自己拆成路点或自写 A*（Synthetic 项目就是自写的）。
2. **掉落物靠"走过去"拾取**；砍树后要扫一遍掉落的原木/树苗。
3. **假人不会随世界重载保留**：连续性靠把记忆存世界（dynamicProperty）+ 重新 summon。
4. **建造是"项目"**：选址存档、先备齐材料再放第一块、选最平的地方、绕开树/水/已有建筑。
5. **安全边界**：不挖岩浆/水邻接、不在坑上开洞、连续报错熔断、主人离线不改世界。
6. **纯逻辑与引擎代码分离**（core/ 可在 Node 里单测，runtime/ 才碰游戏）——我们已按此方向做。
7. ⚠️ **本机 BDS 是一条可行路线**：Synthetic 项目让客户端连本机 `127.0.0.1` 的 BDS，这样 `server-net` 可用，云端 LLM 不再需要 `/connect` 桥接。**免费、在自己电脑上**，需下载 BDS 并可能要解除 Windows 回环限制。待用户决定。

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
