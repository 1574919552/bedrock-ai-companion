# STATUS（每次会话结束前更新）

_最后更新：2026-12-07_

## 一句话现状
M1 阶段 1 **代码完成**：Blueprint 校验（6 单测通过）、限速建造 + 撤销/取消、SimulatedPlayer 伙伴（召唤/跟随/待命/解散/复制皮肤）、伙伴走向工地。仅通过类型检查+单测+打包，**未在游戏内实测**。

## 下一步
1. **用户**按 `docs/TESTING.md` 在 Windows 单机实测，反馈结果（含内容日志报错）
2. 按反馈修正：manifest 依赖版本、SimulatedPlayer 可用性、皮肤复制、导航行为
3. 实测通过后进入 M2（预览、状态显示、记忆）；之后 M3 本机桥接接 LLM

## 发布物
- `release/ai_companion.mcaddon`（`npm run pack` 生成；**代码改动后需重新 pack 并提交**）

## 阻塞 / 需要用户
- 实测需用户本机操作；结果请用户反馈后更新 `docs/api-notes.md`。
- `manifest.json` 依赖版本（server 2.0.0 + gametest 1.0.0-beta）是否与游戏版本匹配：**未验证**，实测报错时优先查这里。
- 许可证待用户确认（建议 MIT）。

## 仓库
- 私有仓库 https://github.com/1574919552/bedrock-ai-companion （会话只能建私有；用户可在 GitHub Settings 改公开）
