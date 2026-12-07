# 架构草案

```
玩家 ──/scriptevent ai:* 或聊天──▶ Script API (游戏内, src/)
                                     │  companion: 召唤 / 跟随 / 状态
                                     │  builder:   蓝图队列 (限速放置)
                                     ▼ (BDS 才可用)
                         @minecraft/server-net  ──HTTP──▶  LLM 网关 (tools/)
                                                     返回 Blueprint JSON
```

## 关键设计
1. **LLM 只产出数据，不产出代码**：输出 `Blueprint` JSON，游戏内校验（方块 ID 白名单、数量上限 `MAX_BLOCKS`、坐标范围）后再执行。
2. **限速放置**：每 tick 最多 `BLOCKS_PER_TICK` 个方块，避免卡服。
3. **可撤销**：放置前记录原方块（TODO），支持 undo。
4. **伙伴记忆**：用 `Entity/World dynamicProperty` 持久化（容量有限，大数据放外部网关）。

## 里程碑
1. 本地跑通 `ai:summon` / `ai:build house`（BDS 或单机开启实验功能）
2. 自定义伙伴实体 + 原生跟随行为
3. BDS 接 LLM 生成蓝图
4. 撤销、预览（粒子轮廓）、多步任务
