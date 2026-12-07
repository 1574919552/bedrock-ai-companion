# 鲸鱼娘模型（自定义实体 ai:whale）
_状态：外观已实测（v0.2.0 截图：模型正常显示、召唤成功，眼睛骨骼被误删已修）；跟随、动画、右键切换仍未实测。_

## 来源与许可
YSM「大肥鱼V1.1」，作者 你个人机CC，CC BY-NC-SA 4.0，署名见 `packs/RP/CREDITS.md`。用户称原作者也遵循开源协议。公开发布前建议联系作者确认。

## 做法
- 决策：伙伴由模拟玩家改为**纯自定义实体**（玩家模型不能单独替换）。BP `entities/ai_whale.json`，RP `entity/ai_whale.entity.json`。
- 几何：YSM 的 `models/main.json` 本就是基岩版 1.12.0 格式，标识改为 `geometry.ai_whale`。YSM 靠 `pre_parallel3` 里的 scale 表达式控制表情/配件显示，基岩版没有，所以按"变量全 0"的默认状态算出默认隐藏骨骼，连同其子骨骼一起删除（已根据实测截图把误删的眼睛骨骼 EyeMotion* 恢复）。**这是估算，可能误删或漏删，需看游戏内截图调整。**
- 动画：只取 `idle`、`walk`（不含 YSM 专有变量）。头部朝向、手部等未做。
- 贴图 1024×1024，几何声明 512×512，UV 按比例缩放，应无影响（未验证）。
- 缩放：沿用 ysm.json 的 0.7（`scripts.scale`）；碰撞盒 0.6×1.3 是估值。

## 行为（全部未实测）
- 跟随：`minecraft:behavior.follow_owner`，召唤时用脚本 `tameable.tame(player)` 设主人；超过 32 格或跨维度脚本传送。
- 右键伙伴切换跟随/待命（v0.2.1 实测无反应；v0.2.2 给实体加了 minecraft:interact 组件，未验证）。`ai:stay` / `ai:follow` 事件增删 follow 组件组。
- 建造时 `sendTo` 直接传送到工地并待命。
- 无法打开伙伴背包等原版 UI。

## 实测要点
1. 开启行为包与资源包，`/scriptevent ai:summon`。
2. 看外观：是否有多余的脸/耳朵/眼镜重叠，截图反馈。
3. 看跟随、走路动画、右键切换。
