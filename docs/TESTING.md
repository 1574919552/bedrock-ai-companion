# 实测指南（Windows 基岩版，单机）

> 以下功能**只做过类型检查/单测/打包，没有在游戏内跑过**。请按步骤实测并把结果反馈（哪步成功/失败、报错原文）。

## 常用测试指令（聊天栏，需开启作弊）
| 类别 | 指令 |
|---|---|
| 伙伴 | `/scriptevent ai:version` 显示版本号，`/scriptevent ai:summon` 召唤，`ai:dismiss` 解除，`ai:follow` 跟随，`ai:stay` 待命，`ai:status` 状态，`ai:debug on|off` 调试输出 |
| 建造 | `ai:build hut`（小屋，24 块橡木板，测整链用）、`ai:build house`（含 2 块玻璃，生存需自备）、`ai:build tower`，`ai:cancel` 中断建造/采集，`ai:undo` 撤销上一次建造 |
| 透视+设计自测（v0.6.39） | 创造模式 `ai:selftest xray`（先 `ai:summon`），约 4 分钟，3 行 PASS/FAIL |
| 规划自测（v0.6.37） | 创造模式 `ai:selftest plan`（先 `ai:summon`），约 2 分钟，看 3 行 PASS/FAIL（绕墙、选址、续建） |
| 跟随自测（v0.6.35） | 创造模式 `ai:selftest follow`（先 `ai:summon`），约 1 分钟，看 1 行 PASS/FAIL |
| 建造自测（v0.6.33） | 创造模式 `ai:selftest build`（先 `ai:summon`），约 2 分钟，3 行 PASS/FAIL |
| 台阶自测（v0.6.28） | `ai:selftest stairs`（先 `ai:summon`），约 1~2 分钟，看聊天栏 3 行 PASS/FAIL |
| 鱼骨挖矿（v0.6.23，未实测） | `ai:mine coal 8 y=40 len=12 branch=6`；钻石 `ai:mine diamond 5`；`ai:cancel` 中断；说明见 docs/mining.md |
| 采集（v0.6.22；石头不够会自动向下挖台阶，未实测） | `ai:gather log|stone|dirt|sand [数量≤64]`；缺料时直接 `ai:build` 会先采再建 |
| 表情 | `ai:emote happy|shy|surprised|angry|cheeky|neutral`，`ai:mouth 0..6` |
| 互动 | 右键切换跟随/待命；潜行+右键只戳 |

## 1. 部署
**最省事（装过 Git 的话）**：仓库根目录 PowerShell 里依次运行（`git pull` 取最新，脚本自动删旧包、解压、复制到 `development_*_packs`；**脚本未在 Windows 上实测过**）：
```powershell
git pull
powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
```
首次需 `git clone https://github.com/1574919552/bedrock-ai-companion.git`（私有仓库，会弹出 GitHub 登录）。

以下是手动方式：
先下载：浏览器登录 GitHub，打开 https://github.com/1574919552/bedrock-ai-companion/blob/main/release/ai_companion.mcaddon ，点右上角下载按钮（Download raw file）。

**方法 A：双击导入**（先关闭游戏再双击；Windows 新版有已知 bug，可能没反应 → 用方法 B 或右键 → 打开方式 → Minecraft）

**方法 B：手动复制（最稳，推荐）**
1. 把 `ai_companion.mcaddon` 改名为 `ai_companion.zip`，右键 → 全部解压缩，得到 `ai_companion_BP` 和 `ai_companion_RP` 两个文件夹。
2. 按 `Win+R`，粘贴下面这行回车，打开游戏数据目录：
   `%appdata%\Minecraft Bedrock\Users\Shared\games\com.mojang`
   （旧版 UWP 路径：`%localappdata%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang`，游戏 1.21.120 之前用这个）
3. `ai_companion_BP` 整个文件夹复制到 `development_behavior_packs\` 里；`ai_companion_RP` 复制到 `development_resource_packs\` 里（没有这两个文件夹就新建）。
4. 重启游戏。之后更新版本：覆盖复制同名文件夹即可。

<details><summary>开发者方式（改代码才需要）</summary>

```bash
npm install
npm run pack      # 重新生成 release/ai_companion.mcaddon
```
</details>

**确认加载的是新版**：进世界后聊天栏第一行应显示 `[AI Companion] v0.1.1 build <时间> loaded`。没有这行或版本不对 = 加载的是旧缓存：
1. 把 `development_behavior_packs\ai_companion_BP` 和 `development_resource_packs\ai_companion_RP` **删掉再重新复制**；
2. 同时检查 `behavior_packs\`、`resource_packs\` 里有没有之前双击导入的同名旧包，有就删；
3. 在世界设置里**移除旧包再重新添加**（世界会记住包版本）；最稳妥是新建一个世界测试。
**每次发新版我都会提高 manifest 版本号。**

## 2. 创建世界
- 新建世界 → 行为包里启用 **AI Companion BP**，资源包启用 **AI Companion RP**
- 实验性玩法：打开 **Beta APIs**；允许作弊（`/scriptevent` 需要）
- 进入世界应看到聊天提示 `[AI Companion] loaded`

## 3. 测试项（逐项记录 ✅/❌）
| # | 指令 | 期望 |
|---|---|---|
| 1 | `/scriptevent ai:summon` | 出现鲸鱼娘实体，聊天栏提示 `[dbg] spawned ai:whale, tame=true` |
| 2 | 走远 | 伙伴自动走过来跟随；跑得很远则传送 |
| 3 | `/scriptevent ai:stay` / `ai:follow` | 原地待命 / 恢复跟随 |
| 4 | `/scriptevent ai:build house` | 面前 3 格外逐块建出小屋；她站墙外 2 格、踩泥土柱、手持方块、挥手臂；换面时一格格爬下再走过去。生存模式需背包有材料（小屋：圆石 100、橡木板 142、橡木半砖 49、玻璃 2、泥土 ≥10），创造模式免费 |
| 5 | `/scriptevent ai:build tower` | 建出塔 |
| 6 | `/scriptevent ai:undo` | 恢复原貌（最近 3 次） |
| 7 | 建造中 `/scriptevent ai:cancel` | 停止；已放的方块可 undo |
| 8 | `/scriptevent ai:build {"name":"t","ops":[{"op":"fill","from":[0,0,0],"to":[3,0,3],"block":"minecraft:gold_block"}]}` | 建出 4×4 金块地面 |
| 9 | `/scriptevent ai:build {"name":"x","ops":[{"op":"set_block","at":[0,0,0],"block":"minecraft:command_block"}]}` | 被拒绝并提示 blocked |
| 10 | `/scriptevent ai:dismiss` | 伙伴消失 |
| 11 | 右键伙伴 | 切换跟随/待命（v0.2.2 加了 minecraft:interact，**未验证**） |
| 12 | 建造时打她一下 | 不掉血，击退并闪红、受击动画，暂停约 0.6 秒后继续（未实测） |

## 4. 常见问题
- 无任何反应：确认行为包已启用、Beta APIs 已开、作弊已开；按 `Ctrl+H` 打开内容日志（Content Log）看脚本报错。
- 报模块/版本错误：`packs/BP/manifest.json` 的依赖版本需与游戏版本匹配（见 STATUS 阻塞项）。
