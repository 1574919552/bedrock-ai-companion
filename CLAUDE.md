# CLAUDE.md
- 目标：基岩版 AI 伙伴（建造/陪伴），Script API + TypeScript。
- 改完代码跑 `npm run typecheck && npm run build`。
- API 以 npm 包类型定义和 learn.microsoft.com 为准；社区文档（jaylydev）仅作辅助，需标注。
- 引用第三方项目前先核对许可证；不确定的内容在 docs/research.md 标 [未验证]。
- LLM 输出只当数据（Blueprint JSON），必须校验后执行。
