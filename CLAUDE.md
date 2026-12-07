# CLAUDE.md — 新会话先读这里（约 1 分钟）

**项目**：基岩版 AI 伙伴（陪伴 + 自动建造），Script API + TypeScript，开源研究项目。

## 读取顺序（按需，别一次全读）
1. `docs/STATUS.md` — 当前进度、下一步、阻塞项（**必读，最先读**）
2. `docs/ROADMAP.md` — 里程碑与任务清单（勾选框）
3. `docs/decisions.md` — 已定决策与约束（不要重复向用户提问）
4. `docs/api-notes.md` — 已核实的 API 事实（不要重复调研）
5. `docs/research.md` — 参考项目与许可证（需要时再读）

## 工作规则
- **每完成一个任务**：勾选 ROADMAP、更新 STATUS、`git commit`（小步提交）、`git push`。
- **会话结束/上下文将满前**：先更新 `docs/STATUS.md` 的"下一步"，保证下个会话零成本接手。
- 单个源文件 < 200 行；一个文件一个职责；纯逻辑（无游戏 API）放可单测的文件。
- 新查到的 API 事实写进 `docs/api-notes.md`（标 [已核实]/[未验证] + 来源），不要只留在对话里。
- 改代码后跑：`npm run typecheck && npm test && npm run build`。
- API 以 npm 类型定义和 learn.microsoft.com 为准；社区资料需标注。
- LLM 输出只当数据（Blueprint JSON），校验后执行；API key 永不进行为包。
- 第三方代码：只借鉴思路，不拷贝（GPL 项目尤其）；引用前核对许可证。
- 未在游戏内实测的功能，文档里必须写"未实测"。
- 用户只能在本机 Windows 实测；需要实测时给出明确步骤并记入 STATUS。
