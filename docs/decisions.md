# 项目决策记录（2026-12-07，来自与项目负责人的问答）

| 项 | 决定 |
|---|---|
| 首个里程碑 | 陪伴 + 自动建造并重 |
| 运行环境 | Windows 基岩版最新正式版，**单机/局域网**（无专用服务器，仅有可联网的 Wi-Fi） |
| 智能来源 | 云端 LLM API |
| 项目定位 | 开源研究项目（公开仓库、文档与示例沉淀） |
| 代码复用 | **只借鉴思路，自己写**；不拷贝 GPL 代码。许可证待定（建议 MIT，需用户确认） |
| 伙伴形态 | 倾向 SimulatedPlayer（皮肤能否自定义，见下） |

## 关键约束与推论
1. 单机里脚本不能联网（`@minecraft/server-net` 仅 BDS）。因此云端 LLM **必须走外部桥接**。
2. 候选桥接：游戏内 `/connect localhost:<port>` 连本机 Node WebSocket 进程（需开启作弊；Windows 可能需放行 UWP 回环；**单机可用性待实测**），Node 进程调用 LLM，再下发 `/scriptevent` 等命令给游戏内脚本。
3. 因此分两阶段：阶段 1 离线（规则 + Blueprint），阶段 2 加 Node 桥接接 LLM。API key 只放本机 Node 进程，**绝不进行为包**。
4. LLM 只输出数据（Blueprint/工具调用 JSON），游戏内校验后执行（参考 MIT 项目的"封闭工具注册表"思路）。

## SimulatedPlayer 皮肤（调查结论：部分确认，须实测）
- 官方 `spawnSimulatedPlayer` 参数只有位置、名字、游戏模式，**没有皮肤参数**。
- 检索结果显示 SimulatedPlayer 上有按 `PlayerSkinData` 更新皮肤的方法，另有 `getPlayerSkin`；**确切方法名与可用范围需对照官方 SimulatedPlayer 文档确认**。
- 社区项目 bedrock-mocap 声称其 SimulatedPlayer 克隆体可带所选皮肤（0–23 预设）；**自定义 PNG 皮肤是否能用、是否必须随资源包提供，尚未证实**。
- 皮肤 PNG 规格：64×32 / 64×64 / 128×128。

## 待实测清单
- [ ] 单机 + Beta APIs 下 `spawnSimulatedPlayer` 是否可用
- [ ] SimulatedPlayer 自定义皮肤方案
- [ ] 单机 `/connect localhost` WebSocket 桥接是否可行
- [ ] `manifest.json` 依赖版本与实际游戏版本是否匹配

## 实测后决策（2026-12-07）
| 项 | 决定 |
|---|---|
| 生存式建造 | 用户选"直接全自动采集+建造"（缺料自己砍树/挖石再回来建）。**风险**：导航卡住、找不到路、掉落物拾取未验证；实现上仍分小步、每步先自测再交给用户实测 |
| 排查方式 | 调试输出打到聊天栏（`ai:debug on/off`，开发期默认开），用户截图反馈 |
| 建筑来源 | 先用模板（改为贴合地形、逐块建造），后期由 LLM 自由设计 |
| 皮肤 | 先查原因再决定。假设：默认 Steve/Alex 皮肤没有 persona 部件，所以"复制"无内容可复制（**未验证**，等调试输出） |
