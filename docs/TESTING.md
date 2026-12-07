# 实测指南（Windows 基岩版，单机）

> 以下功能**只做过类型检查/单测/打包，没有在游戏内跑过**。请按步骤实测并把结果反馈（哪步成功/失败、报错原文）。

## 1. 部署（最简单：双击导入，不用装任何东西）
1. 浏览器登录 GitHub，打开 https://github.com/1574919552/bedrock-ai-companion/blob/main/release/ai_companion.mcaddon ，点右上角下载按钮（Download raw file）。
2. 在 Windows 里**双击**下载到的 `ai_companion.mcaddon`，Minecraft 会自动打开并提示"导入成功"（行为包 + 资源包各一个）。
3. 重新导入新版本时，直接再双击一次即可覆盖。

<details><summary>开发者方式（改代码才需要）</summary>

```bash
npm install
npm run pack      # 重新生成 release/ai_companion.mcaddon
```
</details>

## 2. 创建世界
- 新建世界 → 行为包里启用 **AI Companion BP**，资源包启用 **AI Companion RP**
- 实验性玩法：打开 **Beta APIs**（SimulatedPlayer 需要）；允许作弊（`/scriptevent` 需要）
- 进入世界应看到聊天提示 `[AI Companion] loaded`

## 3. 测试项（逐项记录 ✅/❌）
| # | 指令 | 期望 |
|---|---|---|
| 1 | `/scriptevent ai:summon` | 出现名为 Companion 的"玩家"，皮肤与你相同（皮肤复制失败则为默认皮肤，也记下） |
| 2 | 走远 | 伙伴自动走过来跟随；跑得很远则传送 |
| 3 | `/scriptevent ai:stay` / `ai:follow` | 原地待命 / 恢复跟随 |
| 4 | `/scriptevent ai:build house` | 面前 3 格外分批建出小屋，伙伴走到工地 |
| 5 | `/scriptevent ai:build tower` | 建出塔 |
| 6 | `/scriptevent ai:undo` | 恢复原貌（最近 3 次） |
| 7 | 建造中 `/scriptevent ai:cancel` | 停止；已放的方块可 undo |
| 8 | `/scriptevent ai:build {"name":"t","ops":[{"op":"fill","from":[0,0,0],"to":[3,0,3],"block":"minecraft:gold_block"}]}` | 建出 4×4 金块地面 |
| 9 | `/scriptevent ai:build {"name":"x","ops":[{"op":"set_block","at":[0,0,0],"block":"minecraft:command_block"}]}` | 被拒绝并提示 blocked |
| 10 | `/scriptevent ai:dismiss` | 伙伴消失 |

## 4. 常见问题
- 无任何反应：确认行为包已启用、Beta APIs 已开、作弊已开；按 `Ctrl+H` 打开内容日志（Content Log）看脚本报错。
- 报模块/版本错误：`packs/BP/manifest.json` 的依赖版本需与游戏版本匹配（见 STATUS 阻塞项）。
