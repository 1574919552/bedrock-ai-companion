# STATUS（每次会话结束前更新）

_最后更新：2026-12-07_

## 一句话现状
骨架已推送（占位版伙伴=传送跟随的村民，建造=固定小屋）。**正在做 M1：改为 SimulatedPlayer 伙伴 + Blueprint 校验/撤销。** 所有代码仅通过类型检查与打包，**未在游戏内实测**。

## 进行中
- M1 阶段 1（离线）：见 `docs/ROADMAP.md`。已装 `@minecraft/server-gametest@1.0.0-beta.1.26.66-stable` 类型包（未提交）。

## 下一步（按顺序）
1. 写 `src/build/blueprint.ts`（纯逻辑：schema、校验、展开）+ 单测
2. 写 `src/build/builder.ts`（限速放置、撤销栈、取消）
3. 写 `src/companion/companion.ts`（SimulatedPlayer：召唤/跟随/待命/解散）
4. 更新 manifest（加 gametest 依赖）、README 指令表、本文件
5. 让用户在 Windows 单机实测，按 `docs/decisions.md` 的"待实测清单"记录结果

## 阻塞 / 需要用户
- 实测需用户本机操作；结果请用户反馈后更新 `docs/api-notes.md`。
- 许可证待用户确认（建议 MIT）。

## 仓库
- 私有仓库 https://github.com/1574919552/bedrock-ai-companion （会话只能建私有；用户可在 GitHub Settings 改公开）
