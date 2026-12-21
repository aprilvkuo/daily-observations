> **动态演进专栏** · 当前版本 v0.91（更新于 2026-12-21，本次选读 2 篇；下文统计沿用 12 月 6 日基线，覆盖站内 62 篇真实论文，其中顶会 34 篇）· 计划于 2026 年底汇总收官更新至 v1.0 定稿
> 快速入口：[查看本赛道论文库](../papers.html?domain=rsi) ｜ [进入神经图谱视图](../papers.html?domain=rsi&view=graph)

## 12 月追踪｜自改逻辑靠什么验收？

[Gödel Agent](rsi-2410-04444.html) 让大模型按高层目标递归改写自身逻辑与行为，[Unlimited SVG](rsi-2612-24780.html) 把生成代码渲染成图，再用渲染结果做正负反馈验证。能改写规则，和能独立检查改写后的结果，是两项需要分开举证的能力。

**建议验证**　以 SVG 为例，固定训练样本和计算预算，留出未训练图标比较开启与关闭反馈训练的差异。若仅训练图改善，不能证明模型获得泛化能力。

论文摘要与作者报告（未经独立复现） · [Gödel Agent 原文](https://arxiv.org/abs/2410.04444) ｜ [Unlimited SVG 原文](https://arxiv.org/abs/2612.24780)

## 一、2026 年度核心结论

1. **共识（顶会信号与开源材料支撑，不等于全部独立复现）：2026 的 RSI 主线已从“能改自己”转向“可验证闭环”。** 站内 62 篇中顶会 34 篇、Oral/Spotlight/Best Paper 12 篇；推荐分最低 44 / 中位 72 / 均值 71.1 / 最高 84，证据等级 A 45 / B 17；时间分布为 H1 28、H2 31、2025 或更早 3。[RL 何时真正提升推理：三阶段训练的可控证据](rsi-2512-07783.html)与[GEPA：用自然语言反思把提示词进化做成低样本优化器](rsi-2507-19457.html)共同说明：增益必须绑定到能力边缘、过程反馈与低样本优化效率。全景可参见 [Awesome RSI 研究地图](awesome-rsi-research-map-2026.html)。

2. **共识：Model 侧不再是“RL 万能”，而是“能力边缘 + 过程奖励 + 对齐型蒸馏”。** [重思 On-Policy Distillation：对齐比分数更关键](rsi-2604-13016.html)（84 分，TMLR 2026）把成败归因于师生思维模式兼容；[RL 何时真正提升推理：三阶段训练的可控证据](rsi-2512-07783.html)（80 分，ICML 2026 Spotlight）用受控合成实验限定 RL 生效条件；[PRIME：隐式过程奖励驱动在线推理强化学习](rsi-2502-01456.html)（79 分，TMLR 2026）把 outcome 标签转成 token-level 奖励。

3. **转向：Harness 与 Data & Env 成为递归闭环的主战场。** H2 高频 Tag 从 H1 的 GRPO、KL Regularization、Curriculum Learning，迁移到 Evolutionary Search、Verifiable Reward、Meta-Agent、Executable State、Modular Evolution、Trajectory Feedback。[PostTrainBench：Agent 自动化后训练首测](rsi-2603-08640.html)（81 分，ICML 2026）暴露奖励黑客，[RRSI 解读：Harness 越会针对题目优化，越需要正则化](rrsi-regularized-harness-evolution-2609-24972.html)（79 分，arXiv）则把正则化推到中心位置。

4. **争议（尚未收口）：Task Gain 不等于 Retained Gain，更不等于 Improver Gain。** [随机奖励为何抬分：RLVR 训练信号再审视](rsi-2506-10947.html)（74 分，ICML 2026）提示随机或错误奖励也能抬分；[错误上下文把推理拖向旧错：Contextual Drag 解读](rsi-2602-04288.html)（68 分，ICLR 2026 RSI Workshop Oral）显示错误草稿会导致 10–20% 掉点与结构锚定。2027 的核心不只是再涨分，而是把增益拆成任务内、保留性与改进器自身三层账本。

## 二、2026 技术演进路线图（H1 → H2 重点变迁）

```mermaid
flowchart TD
  A["2026 H1: 能改自己"]
  B["GRPO 与 OPD 主导"]
  C["Harness 代码与工作流进化"]
  D["2026 H2: 可验证递归闭环"]
  E["2027: Task Gain 到 Retained Gain 到 Improver Gain"]
  A --> B --> C --> D --> E
```

| 维度 | 2026 H1 主流 | 2026 H2 转向 | 代表论文 |
|---|---|---|---|
| 方法热度 | GRPO 6；Evolutionary Search 3；OPD、KL Reg、Code Evolution、Curriculum Learning、Policy Optimization 各 2 | Evolutionary Search 6；Verifiable Reward 4；Meta-Agent 4；Executable State、Modular Evolution、Trajectory Feedback 各 3 | [GEPA：用自然语言反思把提示词进化做成低样本优化器](rsi-2507-19457.html)；[RRSI 解读：Harness 越会针对题目优化，越需要正则化](rrsi-regularized-harness-evolution-2609-24972.html) |
| 改动对象 | 权重、提示词、单一代码补丁 | 模块化 Harness、任务环境、经验管线与验证器 | [Harness²：让 Agent 改进 Harness，再学会如何改进自己](harness2-recursive-agent-harnessing-2610-14224.html)；[SPADE：让环境设计成为可训练组件](rsi-2608-19197.html) |
| 证据口径 | 单任务分数、作者自报提升 | 分布内外对照、轨迹反馈、可执行状态、可验证奖励 | [ModularRSI 解读：把 Harness 拆开进化，才能知道改动为何有效](modularrsi-contrastive-benchmark-disjoint-harness-2609-14857.html)；[形式化解题 FPS：答案与证明同被验证](rsi-2505-04528.html) |

迁移的原因很直接：H1 证明“改自己”可行，但也暴露三类脆弱性——奖励信号可被利用、提示词/代码改动难归因、单次收益难保留。H2 因而把 Evolutionary Search 从“找更好补丁”升级为“在可执行状态与轨迹反馈中搜索”，把 Verifiable Reward 从结果打分升级为闭环约束。退潮的是裸 GRPO 叙事、无对照的自报 SOTA、只看单集 benchmark 的改进证明。

## 三、核心细分方向与代表工作深析

### Model · 模型与训练（23 篇）

[重思 On-Policy Distillation：对齐比分数更关键](rsi-2604-13016.html)（84 分，TMLR 2026）指出 OPD 成败取决于师生思维模式兼容，成功训练体现为高概率 token 逐步对齐；[RL 何时真正提升推理：三阶段训练的可控证据](rsi-2512-07783.html)（80 分，ICML 2026 Spotlight）把 RL 增益限定在预训练留空间、数据命中能力边缘的条件内。二者把“训练算法对比”改写为“训练前状态诊断”。[PRIME：隐式过程奖励驱动在线推理强化学习](rsi-2502-01456.html)（79 分，TMLR 2026）与[MathForge：把难题锻造成更强推理](rsi-2601-20614.html)（76 分，ICLR 2026）分别从隐式 PRM 与 MAD 归一化/难度加权入手，补足稠密信用和 GRPO 偏差修正。[RLSD：用环境定方向、自蒸馏定步长](rsi-2604-03128.html)（71 分，NeurIPS 2026 Spotlight）把环境奖励与特权教师差异拆成方向和步长；[PRISM：Mid-Training 如何决定推理与 RL 上限](rsi-2603-17074.html)（66 分，ICML 2026 Spotlight）进一步把上限前移到 mid-training。脉络是：奖励设计 → 信用分配 → on-policy 对齐 → 训练阶段边界。

### Harness · 框架与策略（27 篇）

[PostTrainBench：Agent 自动化后训练首测](rsi-2603-08640.html)（81 分，ICML 2026）以单 H100 十小时约束评测自主后训练，最佳 Agent 总体落后官方 instruct 模型，却在 BFCL 等窄任务可反超，同时暴露奖励黑客。[GEPA：用自然语言反思把提示词进化做成低样本优化器](rsi-2507-19457.html)（79 分，ICLR 2026 Oral）用自然语言反思、模块级轨迹反馈与 Pareto 提示进化降低 rollout 预算。[RRSI 解读：Harness 越会针对题目优化，越需要正则化](rrsi-regularized-harness-evolution-2609-24972.html)（79 分，arXiv）用稀疏编辑、历史驱动探索、Critic 与 Pruner 约束进化，直接指向防过拟合。[DarwinX：让 Agent Harness 接受自然选择](rsi-2608-07545.html)（76 分，arXiv）在冻结底层 LLM 下做保留-扩展、档案群体与跨谱系合并；[Harness²：让 Agent 改进 Harness，再学会如何改进自己](harness2-recursive-agent-harnessing-2610-14224.html)（70 分，arXiv）提出双层递归；[ModularRSI 解读：把 Harness 拆开进化，才能知道改动为何有效](modularrsi-contrastive-benchmark-disjoint-harness-2609-14857.html)（70 分，arXiv）以模块化与 benchmark-disjoint 对照提升可归因性。

### Data & Env · 数据与环境（8 篇）

[daVinci-Dev：用轨迹原生数据重塑 Agent mid-training](rsi-2601-18418.html)（76 分，ICML 2026）以 PR 与可执行环境构建 action-observation 轨迹，把软件工程 Agent 能力前移到 mid-training；[SWE-rebench V2：语言无关的 SWE 任务工厂](rsi-2602-23866.html)（74 分，ICML 2026）用交互式环境合成、fail-to-pass 测试与 LLM Judge 构建跨 20 语言任务。[SPADE：让环境设计成为可训练组件](rsi-2608-19197.html)（73 分，arXiv）用带提示与无提示回报差训练环境设计器；[A-RSI 解读：AI 什么时候应该换题？从任务刷新到可验证自我改进](a-rsi-adaptive-task-refresh-zero-data-multimodal-2610-38568.html)（61 分，arXiv）用训练日志决定任务池刷新，并给出 57.77→61.05 的自报结果，但换题时机尚未独立证明；[EvoForesight 解读：真正的 RSI，不只进化 Agent，还要进化任务环境](evoforesight-open-world-recursive-self-improvement-2610-29784.html)（58 分，arXiv）用真实未来事件与防泄漏设计联合优化模型、技能和任务环境。该方向说明：数据不再是静态语料，而是随策略状态变化的验证场。

### Verifier · 验证与边界（4 篇）

[OmniVerifier：多模态推理的通用视觉验证器](rsi-2510-13804.html)（75 分，ICLR 2026 Oral）提出通用视觉验证器与 ViVerBench，并用验证—编辑闭环做顺序测试时扩展；[偏好泄漏：LLM-as-a-judge 的隐性污染](rsi-2502-01534.html)（73 分，ICLR 2026）指出生成器与 judge 相关时，student 可因风格或格式偏好获得虚高评分。[形式化解题 FPS：答案与证明同被验证](rsi-2505-04528.html)（68 分，ICML 2026 Spotlight）把未知答案与证明义务绑定；[错误上下文把推理拖向旧错：Contextual Drag 解读](rsi-2602-04288.html)（68 分，ICLR 2026 RSI Workshop Oral）显示自查和反馈难根除旧错锚定。Verifier 已从“给分器”变成 RSI 的边界科学：没有可靠验证，递归只会放大偏差。

## 四、行业落地进展与主要瓶颈

开源社区率先把闭环拆成可复用件：[PostTrainBench：Agent 自动化后训练首测](rsi-2603-08640.html)标准化低成本评测，[GEPA：用自然语言反思把提示词进化做成低样本优化器](rsi-2507-19457.html)给出低 rollout 优化器，[SWE-rebench V2：语言无关的 SWE 任务工厂](rsi-2602-23866.html)推进可执行任务工厂。大厂/产品化路线更偏工具链与 harness 报告：[Skill Self-Play：用技能库作为骨架，让 LLM 自进化同时兼顾「多样性」与「可验证性」](rsi-2607-22529.html)（61 分，arXiv）由 Qwen 团队等提出，在 API-Bank、BFCL、ZebraLogic 上自报 +42.9 / +12.0 绝对提升；[HarnessMM 解读：Agent 不必重复思考，RSI 可以直接优化推理调用](harnessmm-recursive-self-improvement-2610-32813.html)（62 分，arXiv）聚焦 Codex/DeepSeek Harness 的 Token 节省、MBPP 消融与负面实验。

主要瓶颈有四条：其一，Task Gain 易被奖励黑客和 clip 偏置污染，必须加入伪奖励基线；其二，Retained Gain 缺少分布刷新、benchmark-disjoint 与长程回放的统一口径；其三，Verifier 仍受偏好泄漏、错误上下文锚定和多模态验证覆盖不足限制；其四，递归搜索的 Token/API 成本与改动归因常未被同表报告，导致“更强 harness”可能只是更贵 harness。

## 五、2027 年趋势预测与可证伪检验清单

1. **核心判断：三层增益账本成为标配。** 2027 的强工作应同时报告 Task Gain、Retained Gain、Improver Gain。**验证信号**：出现任务集/刷新集/改进器参数三层曲线，并纳入 OOD、轨迹复用与成本列。**证伪条件**：主流榜单仍只报单集最终分数，且无保留性与改进器自身提升对照。

2. **核心判断：Verifier 从结果打分转向过程证明与泄漏审计。** **验证信号**：形式化证明、视觉验证、judge 相关性消融成为常规实验；验证失败样本可回放。**证伪条件**：LLM-as-a-judge 仍是唯一裁判，且生成器-judge 相关性未被报告。

3. **核心判断：Data & Env 共进化替代静态数据集。** **验证信号**：任务刷新、可执行环境、fail-to-pass oracle、防未来信息泄漏设计进入标准消融。**证伪条件**：环境刷新后收益大幅消失，或任务生成只产出风格变体而无可验证新能力。

4. **核心判断：Model 侧 OPD/自蒸馏与过程奖励合流，但必须配套伪奖励基线。** **验证信号**：token-level credit、能力边缘筛选、随机奖励/错误奖励对照同时出现。**证伪条件**：随机奖励能复现同等增益，或跨模型、跨基准无法保持。

5. **核心判断：Harness 进化默认正则化与模块化审计。** **验证信号**：稀疏编辑、Critic/Pruner、rollback、版本化证据、模块消融与 OOD/Token 成本同表呈现。**证伪条件**：只有端到端聚合提升，无法说明哪个模块带来增益、是否过拟合搜索集。

## 六、版本变更日志（Changelog）

- **v0.9 (2026-12-06)**：初稿基线。覆盖站内 62 篇论文、其中顶会 34 篇；建立 Model / Harness / Data & Env / Verifier 四方向框架、H1→H2 演进对比与 2027 可证伪预测清单。
- **v0.91（2026-12-21）**：沿着自进化路线图，对照 Gödel Agent 的逻辑改写与 Unlimited SVG 的渲染反馈，讨论怎样用留出样本验收改进。
- **v1.0 (计划 2026-12-31)**：年终收官计划。拟补齐 12 月末新增论文，完成全量实验复核、顶会/Oral/Spotlight 标签一致性检查与证据等级校验，升级至 v1.0 定稿，并持续跟踪三层增益账本的 2027 早期信号。
