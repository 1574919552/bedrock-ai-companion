# R3 连通性验证（不改伙伴代码）

目的：确认单机里 `/connect` 能连上本机程序，聊天能到程序、程序能回消息。通过后 R12/R13 才能走"本机桥接"方案。

## 步骤（Windows）
1. 需要 Node.js（命令行输入 `node -v` 能显示版本；没有就装 LTS 版）。
2. 在本目录打开命令行：`npm install`，然后 `npm start`。看到 `监听 ws://localhost:3000` 即成功。
3. 游戏设置 → 常规 → 个人资料：**关闭"需要加密的 WebSocket"**。
4. 进世界（开作弊），聊天栏输入 `/connect localhost:3000`。
5. 程序窗口应显示"游戏已连接"，聊天栏出现 `[bridge] 已连接`。随便说一句话，聊天栏应回 `[bridge] 收到：你说的话`。

## 如果连不上
- 提示 "Encrypted Session Required"：第 3 步没关。
- 程序没有任何反应（Windows 默认禁止商店版连本机回环）：用**管理员**命令行执行一次
  `CheckNetIsolation.exe LoopbackExempt -a -n="Microsoft.MinecraftUWP_8wekyb3d8bbwe"`，再重试。（新版 Minecraft Bedrock 不是 UWP 打包时，包名可能不同，把报错发我。）
- 把程序窗口和聊天栏的输出截图发我。

## 说明
- 协议依据社区资料（<https://www.s-anand.net/blog/programming-minecraft-with-websockets/>，基于 1.16 的写法，官方称已过时），字段名两种写法都兼容，**未在你的游戏版本上验证**，这正是本轮要测的。
- 本程序已用模拟客户端自测过收发逻辑，但没有连过真实游戏。
- 无 API key，不联网。

---
# R12/R13：对话 → 大模型 → 动作（v0.7）
- 模型：Command Code Provider API（OpenAI 兼容），`https://api.commandcode.ai/provider/v1/chat/completions`，默认模型 `deepseek/deepseek-v4.1-flash`（环境变量 `CMD_MODEL` 可换）。
- **key 只从环境变量 `CMD_API_KEY` 读**，不进行为包、不进仓库、不发给游戏。没设 key 时自动用 `rules.mjs` 关键词规则（同样的动作 JSON）。
- 模型输出只当数据：`actions.mjs` 白名单校验并截断数值，再以玩家身份执行 `/scriptevent ai:xxx`。
- 默认所有聊天都交给她；模型判断不是对她说的就返回空不回应。`BRIDGE_WAKE=1` 改回只处理带“鲸鱼”的话。同一玩家调用模型间隔 ≥1.5 秒，忙时新话合并排队。
- 单测：`node --test test/actions.test.mjs`。
