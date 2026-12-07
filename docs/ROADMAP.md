# ROADMAP

图例：[x] 完成　[ ] 待做　（✅实测 = 用户在游戏内验证过）

## M0 骨架与调研
- [x] 仓库、工具链（TS + esbuild）、类型检查/打包通过
- [x] 调研：官方文档、参考项目与许可证（`research.md`）
- [x] 需求澄清与决策（`decisions.md`）
- [x] 项目管理文档（本套文档）

## M1 离线阶段（单机，无 LLM）
- [x] Blueprint：schema、校验（方块白名单/黑名单、数量与尺寸上限）、展开、单测
- [x] Builder：限速放置、撤销栈（最近 3 次）、取消
- [x] 内置示例蓝图：house / tower
- [x] 伙伴：SimulatedPlayer 召唤/解散/跟随/待命，复制玩家皮肤
- [x] 伙伴建造联动：走到工地、朝向建造点
- [x] 指令表与 README 更新
- [ ] ✅实测：spawnSimulatedPlayer、皮肤、建造、撤销（用户）

## M1.5 生存式伙伴（实测后新增，用户需求）
- [ ] 排查并修复：伙伴不跟随、皮肤复制失败（加调试输出）
- [x] 建造改为逐块放置（约 6.7 块/秒，自底向上），生存模式消耗玩家背包材料（脚本放置，**未实测**；自定义实体不能真的拿工具放方块）
- [ ] 采集：砍树、挖石、挖土（`breakBlock` + 导航），拾取掉落物
- [x] 建造贴合地形：起点吸附到地面，水中/无地面拒绝建造，地板下用圆石垫基最多 4 格（**未实测**）
- [x] 材料清单：蓝图 → 统计 → 缺料则报告缺什么并停止（未实测）；缺料后自己去采集：**未做**（流程借鉴 Baritone/Autobuild：对比背包→缺料先挖→再建）
- [ ] 自写寻路：长途分段路点或 A*（`system.runJob` 分帧），避开岩浆/水/树冠
- [ ] 掉落物拾取 + 砍树后扫树苗
- [ ] 建造项目化：选最平地点、存档可续建、先备齐材料再放第一块
- [ ] 安全边界：不挖岩浆/水邻接、连续 3 次错误熔断、主人离线暂停
- [ ] 评估复用 Verdant（MIT）的 mining/drops/navigation 模块（需保留版权声明，并在最新版本自测）

## M2 预览与体验
- [ ] 建造前轮廓预览（粒子/临时方块）
- [ ] 伙伴状态显示（actionbar）、简单规则对话
- [ ] 伙伴记忆（dynamicProperty）

## M3 云端 LLM（本机 Node 桥接）
- [ ] 验证单机 `/connect localhost:端口` WebSocket 可行（✅实测）
- [ ] `tools/bridge`：Node WS 服务，接收 PlayerMessage，调用 LLM
- [ ] LLM 输出 Blueprint/工具调用 JSON → 校验 → `/scriptevent` 下发
- [ ] （可选）桥接同时暴露为 MCP 服务器，让 Claude Code 等外部智能体直接驱动（借鉴 Numen 的外接大脑）
- [ ] 设计"原子动作"JSON 协议（移动/挖/放/看），LLM 一次输出多步计划，游戏内校验后执行
- [ ] API key 仅在本机 .env，加入 .gitignore（已含）

## M4 开源整理
- [ ] 选定许可证、CONTRIBUTING、示例与演示 GIF
- [x] 已改用自定义实体作为伙伴（SimulatedPlayer 方案弃用，见 docs/whale-model.md）
