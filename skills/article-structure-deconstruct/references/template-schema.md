# 模板字段（与 ContentForge `Template` 对齐）

| 字段 | 说明 |
| --- | --- |
| `name` | 模板名，如"观点长文 · 多论点递进暴论骨架" |
| `category` | `quick_comment` / `deep_dive` / `tool_review` / `opinion_clash` |
| `title_formulas` | 2–3 条标题公式，用 `【槽位】` 表示可替换内容 |
| `opening_hook` | `{hook_type, writing_instruction, suggested_words}` |
| `argument_slots` | 2–4 个 `{slot_name, progression_logic, writing_guidance}` |
| `case_citation_rules` | 事实/数据必须绑定素材并标注 `[1][2]`，缺证据则留白 |
| `ending_action` | 结尾动作（收束句 + 互动/福利/延伸阅读） |
| `tone_style` / `forbidden_words` / `case_preferences` | 绑定本 IP 的"皮"，由人工校准 |
| `extraction_rationale` | 拆解依据：样本数、篇幅、章节数、识别到的范式 |
