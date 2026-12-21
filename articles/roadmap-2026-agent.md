> **动态演进专栏 · 当前版本 v0.91（更新于 2026-12-21，本次选读 2 篇；下文统计沿用 12 月 6 日基线，覆盖站内 62 篇真实论文，其中顶会 36 篇）· 计划于 2026 年底汇总收官更新至 v1.0 定稿**
> 快速入口：[查看本赛道论文库](../papers.html?domain=agent)｜[进入神经图谱视图](../papers.html?domain=agent&view=graph)

## 12 月追踪｜点准率高为何还会办错事？

[CAMEL](rsi-2612-18082.html) 用可复用模块管理多智能体状态，[Manina](rsi-2612-00985.html) 在一次前向传播中直接定位屏幕元素。前者管任务编排，后者管视觉定位，两者解决不同层面的错误来源。

**建议验证**　把周一的会议改到周二，若新增了周二的会议却忘了删除旧日程，每一步都可能点得很准。固定定位器与预算只换编排，查最终日历日期及重复事件。点准率不能代替任务完成率。

论文摘要与作者报告（未经独立复现） · [CAMEL 原文](https://arxiv.org/abs/2612.18082) ｜ [Manina 原文](https://arxiv.org/abs/2612.00985)

## 一、2026 年度核心结论

本轮路线图把“已验证共识”限定为：有 2026 顶会标签、明确开源/可执行信号支撑的工程方向；凡摘要中写明“作者自报为主、完整实验或独立复现待核验”的，一律放入争议栏，不把热度等价为结论。

1. **共识：检索接口正在从固定 top-k 转向直接语料交互。** [直接语料交互](rsi-2605-05242.html)（83分 / NeurIPS 2026 / 2026-05）让 Agent 用 grep/file read/shell 操作 raw corpus；[AgentFlow](rsi-2510-05592.html)（76分 / ICLR 2026 Oral / 2026-04）把规划器嵌入多轮工具循环。**争议**：二者数据均提示自报增益显著，但完整实验与独立复现仍待核验。

2. **共识：Memory 从“塞上下文”变成可训练外部状态。** [SkillOpt](rsi-2605-23904.html)（83分 / NeurIPS 2026 / 2026-05）把 skill 文档作为外部状态；[让 Agent 学会设计自己的记忆架构](rsi-2602-07755.html)（68分 / ICLR 2026 RSI Workshop Oral / 2026-04）让 Meta Agent 搜索记忆架构。**争议**：前者外部关注高但复现待核验，后者完整实验和公开审稿仍待核验。

3. **共识：多智能体没有退场，但被状态、审计与可执行证明重新约束。** [IDS](rsi-2605-23109.html)（67分 / NeurIPS 2026 Oral / 2026-05）让代码与 Rocq 局部证明协同进化；[FreeHand](rsi-2612-02442.html)（73分 / arXiv / 2026-12）把流程、工具与记忆决策交回模型。**争议**：极简 Harness 是否普遍优于重型编排，目前主要是作者自报。

4. **共识：Eval 主战场从“答题正确”转向企业级长程硬任务。** [SWE-Bench Pro](rsi-2509-16941.html)（76分 / ICML 2026 / 2026-09）强调抗污染、长程多文件；[EnterpriseOps-Gym](rsi-2603-13594.html)（72分 / ICML 2026 / 2026-03）自报最强模型成功率仅 37.4%；[NatureBench](rsi-2606-24530.html)（70分 / arXiv / 2026-06）自报最强模型仅 17.8% 超过 SOTA。**争议**：这些硬基准的覆盖度、污染隔离与复现成本尚未收口。

## 二、2026 技术演进路线图（H1 → H2 重点变迁）

```mermaid
flowchart TD
  A["H1 重脚手架堆叠"]
  B["H1 工具循环与技能库"]
  C["H1 可验证评测补课"]
  D["H2 极简原语与文件记忆"]
  E["H2 审计状态与执行契约"]
  F["H2 企业级长程硬基准"]
  A --> D
  B --> E
  C --> F
```

| 维度 | 2026 H1 主流 | 2026 H2 转向 | 代表论文 |
|---|---|---|---|
| 编排 | GRPO、Skill Library、Multi-Agent Orchestration 高频 | Token Efficiency、Context Compaction、Belief States 抬头 | [AgentFlow](rsi-2510-05592.html)、[FreeHand](rsi-2612-02442.html) |
| 记忆 | 语义压缩、技能库、经验蒸馏 | 上下文文件化、信念状态、压缩准则优化 | [Context Language Models](rsi-2609-37725.html)、[ABBEL](rsi-2604-02721.html) |
| 执行 | 可执行环境、sandbox rollout、渲染反馈 | 审计状态、只读审计、契约与沙箱隔离 | [EvoCUA](rsi-2601-15876.html)、[长程 Agent 的关键：用审计状态替代自评轨迹](rsi-2608-01964.html) |
| 评测 | 工具编排、深度研究、规则/LLM 判分 | 长程多文件、企业状态化、隐藏断言与成本约束 | [Terminal-Bench](rsi-2601-11868.html)、[SWE-Bench Pro](rsi-2509-16941.html) |

迁移的直接原因是收益来源变了：H1 高频 Tag 中 GRPO 4 次、Skill Library 4 次、LLM-as-a-Judge 3 次，说明社区在补“让 Agent 会行动”的能力；H2 高频 Tag 中 Token Efficiency 2 次，Code Reconstruction、Held-out Evaluation、Item Response Model、Sandbox Isolation、Belief States、Context Compaction 各 1 次，重点转为“让 Agent 可被约束、可被审计、成本可控”。退潮的是无差别增加子智能体、固定 top-k 检索、只看最终答案的评测；留下的是直接语料接口、可编辑 Skill/Context、执行状态与硬基准。

## 三、核心细分方向与代表工作深析

### Harness · 框架与编排（35 篇）

- [直接语料交互](rsi-2605-05242.html)（83分 / NeurIPS 2026 / 2026-05）：DCI 以 grep/file read/shell 直触 raw corpus，替代固定 top-k；自报提准降本，复现待核验。
- [AgentFlow](rsi-2510-05592.html)（76分 / ICLR 2026 Oral / 2026-04）：Flow-GRPO 把稀疏轨迹奖励广播为逐步更新，代表“在线规划器”路线。
- [EvoCUA](rsi-2601-15876.html)（79分 / NeurIPS 2026 / 2026-01）：可验证合成任务、异步 sandbox rollout 与迭代经验闭环，OSWorld 自报 56.7%。
- [Meta-Harness](rsi-2603-28052.html)（75分 / COLM 2026 / 2026-03）：从文件系统读取历史 harness、分数与轨迹，自动搜索模型外壳。
- [长程 Agent 的关键：用审计状态替代自评轨迹](rsi-2608-01964.html)（77分 / arXiv / 2026-08）：Manage-Execute-Audit 用只读审计与显式任务状态替代自评轨迹。
- [FreeHand](rsi-2612-02442.html)（73分 / arXiv / 2026-12）：Self-Timed Shell、Runtime Metering、Minimal Tool Surface，把决策权交回模型；自报 11 个 settings 更低成本超过主流 harness。

脉络很清楚：Harness 从“多写几层调度器”转向“减少工具面、暴露状态、让模型自计时、让审计独立于执行”。RecursiveMAS 的潜空间递归和 IDS 的证明回路说明，协同本身不是问题，问题是文本通信和不可验证自由度。

### Memory · 记忆与规划（11 篇）

- [SkillOpt](rsi-2605-23904.html)（83分 / NeurIPS 2026 / 2026-05）：冻结 Agent 的 skill 文档作为外部状态，含轨迹编辑、预算约束、验证门与拒绝缓存。
- [旧观察遮蔽的双刃剑：搜索代理适用边界图](rsi-2606-00408.html)（83分 / EMNLP 2026 / 2026-05）：多模型、多检索器、离线/在线基准显示收益取决于检索召回与模型过滤能力交互。
- [让模型编辑自己的上下文：Context Language Models 解读](rsi-2609-37725.html)（78分 / arXiv / 2026-09）：把 context 变成可编辑文件，模型直接改写与学习管理；预印本且缺独立复现。
- [SimpleMem](rsi-2601-02553.html)（75分 / ICML 2026 / 2026-04）：语义门控压缩、在线合成与意图感知多视图检索，有代码与社区关注。
- [ACON](rsi-2510-00615.html)（73分 / ICML 2026 / 2026-09）：失败驱动的压缩准则优化历史与观测，并蒸馏小模型降开销。
- [ABBEL](rsi-2604-02721.html)（67分 / arXiv / 2026-07）：把摘要改写为自然语言信念状态，用 belief grading 缩小与 full context 的差距。

Memory 的主线是“外化—可编辑—可训练—可压缩”。外化让记忆脱离上下文窗口；可编辑让模型能改 skill/context 文件；可训练让编辑操作进入 GRPO 或 RL；可压缩则从“存得多”转为“留得住证据”。但 observation masking、context compaction 都有边界条件，不能默认普适。

### Eval · 安全与评测（16 篇）

- [SWE-Bench Pro](rsi-2509-16941.html)（76分 / ICML 2026 / 2026-09）：用 copyleft 与私有商业代码构建抗污染、长程多文件评测。
- [EnterpriseOps-Gym](rsi-2603-13594.html)（72分 / ICML 2026 / 2026-03）：164 张表、512 个工具、1150 个任务，自报最强模型成功率仅 37.4%。
- [Terminal-Bench](rsi-2601-11868.html)（71分 / ICLR 2026 / 2026-01）：89 个真实终端任务、容器环境和可执行测试，材料显示前沿 Agent 完成率不足 65%。
- [DeepResearch Bench](rsi-2506-11763.html)（72分 / ICLR 2026 / 2026-04）：100 个博士级任务、RACE 报告评分与 FACT 引用核验，开源与外部信号较强。
- [FrontierCS 2](rsi-2610-29932.html)（71分 / arXiv / 2026-12）：删除论文仓库关键贡献代码，要求隐藏工作负载逐指标超越作者实现，头部模型最高 28/48 通过。
- [AgentLeak](rsi-2602-11510.html)（69分 / arXiv / 2026-01）：七通道隐私泄露基准显示系统总暴露 68.9%，输出审计漏掉 41.7% 违规。

Eval 的变化不是“更难”三个字，而是四个维度同时收紧：任务更长、状态更真实、污染更难、审计更深。只评最终答案会漏掉内部消息、共享记忆和失败恢复过程；这也是 Claw-Eval 一类轨迹证据评测出现的背景。

## 四、行业落地进展与主要瓶颈

开源/社区路线更像“先给出可跑基准，再倒逼工程抽象”。DeepResearch Bench 的引用核验、Terminal-Bench 的容器化可执行测试、Claw-Eval 的轨迹证据与安全扰动，说明社区正在把“可信评测”做成基础设施。大厂/闭源路线则更多以模型报告形态出现：[Kimi K2.5](rsi-2602-02276.html)（78分 / arXiv / 2026-02）强调文本-视觉联合训练与并行编排；[Qwen3-Coder-Next](rsi-2603-00729.html)（77分 / arXiv / 2026-02）强调 80B 总参数、3B 激活 MoE 与可验证智能体训练。两者都代表工程整合能力，但材料均要求保留证据边界。

主要瓶颈有四条：

1. **复现瓶颈**：DCI、AgentFlow、FreeHand 等工作普遍有自报增益，摘要反复提示完整实验或独立复现待核验；推荐分最高 83、证据等级 A60/B2 也说明“证据充分度”分层明显。
2. **成本瓶颈**：H2 的 Token Efficiency、Context Compaction、Runtime Metering 说明 token 与运行时已是硬约束；只靠更长上下文或多智能体轮询的方案正在失去性价比。
3. **长程状态瓶颈**：企业任务不是单轮问答，而是表、工具、策略和安全拒绝共同作用；[EnterpriseOps-Gym](rsi-2603-13594.html) 的 37.4% 与 [Terminal-Bench](rsi-2601-11868.html) 的不足 65% 说明距离稳定生产仍有差距。
4. **安全审计瓶颈**：[AgentLeak](rsi-2602-11510.html) 证明最终输出变干净不等于系统安全；内部消息、共享记忆与通道级证据必须进入评测协议。

## 五、2027 年趋势预测与可证伪检验清单

1. **核心判断：极简原语会继续挤压重型脚手架。**  
   **2027 验证信号**：更多工作复现 [FreeHand](rsi-2612-02442.html) 式的 Minimal Tool Surface、Self-Timed Shell、Runtime Metering，并在相同骨干上报告成本和成功率曲线。  
   **证伪条件**：主流增益仍主要来自增加子智能体、外层循环和手工 prompt 模板，且极简 harness 在同类任务上持续落后。

2. **核心判断：Skill/Context 编辑会变成可训练动作。**  
   **2027 验证信号**：[SkillOpt](rsi-2605-23904.html)、[让模型编辑自己的上下文：Context Language Models 解读](rsi-2609-37725.html) 路线出现公开复现，编辑预算、验证门、拒绝缓存成为标准消融项。  
   **证伪条件**：增益只在单一骨干或单一任务集出现，移除验证门和预算约束后性能几乎不变。

3. **核心判断：审计状态与执行契约会进入默认工程栈。**  
   **2027 验证信号**：[长程 Agent 的关键：用审计状态替代自评轨迹](rsi-2608-01964.html) 类 Manage-Execute-Audit 被更多基准采用，输出审计与内部通道审计分离。  
   **证伪条件**：内部泄露和状态漂移仍只能通过最终答案发现，契约验证无法降低长程失败率。

4. **核心判断：企业长程硬基准将取代“通用聊天式”Agent 评分。**  
   **2027 验证信号**：[SWE-Bench Pro](rsi-2509-16941.html)、[Terminal-Bench](rsi-2601-11868.html)、[EnterpriseOps-Gym](rsi-2603-13594.html) 的变体普遍披露污染隔离、成本约束和状态化工具调用。  
   **证伪条件**：分数在短期内迅速饱和，却无法迁移到多文件或有状态工具任务。

5. **核心判断：证据标准会收紧到“作者自报不算终局”。**  
   **2027 验证信号**：更多论文补充 held-out evaluation、独立复现、公开审稿评分与成本曲线；[FrontierCS 2](rsi-2610-29932.html)、[NatureBench](rsi-2606-24530.html) 这类强验证设计被跟进。  
   **证伪条件**：预印本继续主导，关键数值长期缺完整表格、代码或第三方复现。

## 六、版本变更日志（Changelog）

- **v0.9（2026-12-06）初稿基线**：覆盖站内 62 篇真实论文、其中顶会 36 篇；确认推荐分最低 66 / 中位数 72 / 均值 72.9 / 最高 83，证据等级 A60/B2；建立 Harness / Memory / Eval × H1→H2 × 2027 可证伪预测清单。
- **v0.91（2026-12-21）**：从 CAMEL 的任务编排到 Manina 的屏幕定位，用日历改期拆解点准率与任务完成率的差别。
- **v1.0（计划 2026-12-31）年终收官计划**：补齐 12 月末新增论文，复核顶会与 Oral/Spotlight 条目分布、补录公开审稿与独立复现状态，升级至 v1.0 定稿并冻结 2027 可证伪预测清单。
