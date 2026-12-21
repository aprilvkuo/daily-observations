> **动态演进专栏** · 当前版本 v0.91（更新于 2026-12-21，本次选读 2 篇；下文统计沿用 12 月 6 日基线，覆盖站内 48 篇真实论文，其中顶会 28 篇）· 计划于 2026 年底汇总收官更新至 v1.0 定稿
> 快速入口：[查看本赛道论文库](../papers.html?domain=ai) ｜ [进入神经图谱视图](../papers.html?domain=ai&view=graph)

## 12 月追踪｜找对照片和改对照片，怎么分开验收？

[WeGen2](rsi-2612-01618.html) 在原生像素空间统一理解与生成，[WeMM](rsi-2612-15097.html) 把文本、图像等映射到同一向量空间。前者负责编辑生成，后者负责跨模态检索与对齐。

**建议验证**　“找出海边那张照片，把红伞改成蓝色。”先看检索结果的前五张里有没有目标照片。再直接给编辑模型正确的原图，看伞是否变蓝、伞外的海面有没有被误改。分开测试，才能知道该修哪一步。

论文摘要与作者报告（未经独立复现） · [WeGen2 原文](https://arxiv.org/abs/2612.01618) ｜ [WeMM 原文](https://arxiv.org/abs/2612.15097)

## 一、2026 年度核心结论

年度快照：48 篇真实论文全部为 A 级证据，推荐分 65–83，中位数 73、均值 73.4；时间上 H1 34 篇、H2 14 篇。下文把“共识”限定为顶会标签或开源信号已成立的**方向判断**，不把作者自报数值等同独立复现；凡预算、消融、完整实验未收口者，均列入“争议”。

1. **共识：架构创新已从“堆 MoE”转为多维稀疏协同。** [Qwen3.8-Flash-Next](rsi-2608-30320.html)（83分，arXiv）、[DeepSeek-V4](rsi-2606-19348.html)（81分，arXiv）与 [Engram](rsi-2601-07372.html)（78分，ACL 2026）显示，稀疏轴同时扩展到路由、注意力、条件记忆、残差稳定与系统成本。**争议：跨架构可迁移性。** [IndexCache](rsi-2603-12201.html)（81分，COLM 2026）称移除 75% indexer 后近乎无损，但完整实验仍待核验。
2. **共识：测试时算力由“更长 CoT”转向“并行 + 置信度调度”。** [PaCoRe](rsi-2601-05593.html)（76分，ACL 2026）把并行探索、结论压缩与消息传递推到百万级 TTC；[ReBalance](rsi-2603-12372.html)（73分，ICLR 2026）、[DeepConf](rsi-2508-15260.html)（72分，ICLR 2026）、[DEER](rsi-2504-15895.html)（72分，ICLR 2026）共同指向动态裁剪。**争议：预算口径不统一。** [dLLM 灵活性陷阱](rsi-2601-15165.html)（80分，ICML 2026）与 [dLLM 采样策略学习](rsi-2512-09106.html)（70分，ICML 2026 Oral）对“自由度是否有利推理”给出相反张力。
3. **共识：奖励模型正在推理化。** [RM-R1](rsi-2505-02387.html)（76分，ICLR 2026）用 Chain-of-Rubrics 先推理后判断；[P-GenRM](rsi-2602-12116.html)（69分，ICLR 2026 Oral）把个性化偏好变成可裁剪评分链；[EigenBench](rsi-2509-01938.html)（70分，ICLR 2026 Oral）以模型互评量化价值对齐；[UDM-GRPO](rsi-2604-18518.html)（73分，ICML 2026 Spotlight）稳定离散扩散 RL。**争议：偏好真值与跨场景泛化未闭环。**
4. **共识：安全对齐前移到过程与训练先验。** [CoT-Control](rsi-2603-05706.html)（74分，ICML 2026）把 CoT 可控性作为安全金丝雀；[对齐预训练](rsi-2601-10160.html)（70分，ICML 2026 Spotlight）显示 AI 话语能塑造行为先验；[熵自适应微调](rsi-2601-02151.html)（71分，EMNLP 2026 Findings）用不确定性抑制灾难性遗忘。**争议：当前模型可控性低，防遗忘与对齐强度仍需联合核验。**

## 二、2026 技术演进路线图（H1 → H2 重点变迁）

```mermaid
flowchart TD
A["H1: 长上下文与 MoE 工程化"] --> B["H1: GRPO 与 RLVR 常规化"]
B --> C["H1至H2: KV 与稀疏索引精细压缩"]
C --> D["H2: 并行测试时算力与置信度裁剪"]
D --> E["H2: 奖励推理化与过程可控对齐"]
E --> F["2027: 可证伪闭环"]
```

| 维度 | 2026 H1 主流 | 2026 H2 转向 | 代表论文 |
|---|---|---|---|
| 架构主轴 | MoE、SWA、MTP 组合 | DSA/GDN/KDA、条件记忆、低比特 | [Qwen3.8-Flash-Next](rsi-2608-30320.html)、[Engram](rsi-2601-07372.html) |
| KV/注意力 | KV Cache 高频，RoPE 前压缩 | 跨层索引复用、FP4 KV、有界重放 | [IndexCache](rsi-2603-12201.html)、[DeepSeek-V4.1-Flash](rsi-2609-19969.html)、[TriAttention](rsi-2604-04921.html) |
| 推理算力 | GRPO/RLVR 拉长 CoT | 并行探索、动态深度、早停 | [PaCoRe](rsi-2601-05593.html)、[DeepConf](rsi-2508-15260.html)、[PoLar](rsi-2606-06574.html) |
| 后训练/对齐 | DPO、偏好策展、蒸馏 | 合成上采样、Midtraining、扩散 RL | [RM-R1](rsi-2505-02387.html)、[UDM-GRPO](rsi-2604-18518.html) |
| 评测口径 | 自报 SOTA 与开源信号并置 | 预算、成本、复现边界上升 | [MoE 推理最优稀疏性](rsi-2508-18672.html)、[Gemma 4](rsi-2607-02770.html) |

迁移不是单点替换。H1 高频标签中 GRPO 5 次、Multi-Token Prediction 4 次、KV Cache 4 次、RLVR 3 次；H2 仍保留 GRPO、KV Cache、Sparse Attention，但新增 Ternary Quantization、Post-Training Quantization、Synthetic Data Upsampling、Blocklist Filtering、Midtraining、Out-of-Context Learning。原因是长上下文成本从“显存不够”升级为索引、缓存、比特、调度共同约束；推理收益也从“多采样”转向“何时停止、如何并行”。退潮的旧思路包括只看训练损失、只堆总参数、固定启发式解码，以及只做输出层偏好对齐。[CAT-Q](rsi-2606-26650.html)（74分，ICML 2026 Oral）用 512 样本做三值量化，[MoE 推理最优稀疏性](rsi-2508-18672.html)（71分，ICLR 2026 Oral）强调 Active FLOPs 与 TPP，正是这一转向的注脚。

## 三、核心细分方向与代表工作深析

### Architecture · 架构与效率

架构主线是从“结构稀疏”走向“系统稀疏”：MoE/SWA/MTP 解决激活与延迟，DSA、条件记忆与 KV 压缩继续削掉隐藏二次项。

- [Qwen3.8-Flash-Next](rsi-2608-30320.html)（83分，arXiv）：GDN/QSA 混合、Gated Residual 与离卡 n-gram embedding 联合质量、成本和稳定性；完整实验待核验。
- [DeepSeek-V4](rsi-2606-19348.html)（81分，arXiv）：CSA/HCA、mHC、Muon 与 MoE 工程协同，面向百万 token 长上下文。
- [IndexCache](rsi-2603-12201.html)（81分，COLM 2026）：多数层复用少数 Full 层 top-k 索引，直指 DSA 的 indexer 成本。
- [Engram](rsi-2601-07372.html)（78分，ACL 2026）：哈希 n-gram 查表与门控融合，把静态知识变成 MoE 之外的条件稀疏轴。
- [TriAttention](rsi-2604-04921.html)（77分，ICML 2026）：利用 RoPE 前 Q/K 中心与三角级数筛 KV；AIME/MATH 上报告 2.5 倍吞吐或 10.7 倍显存下降。
- [DeepSeek-V4.1-Flash](rsi-2609-19969.html)（74分，arXiv）：CED、CSA2、FP4 KV 与有界重放，把每 token 全局 KV 压到 890 字节。

### Reasoning · 推理与后训练

推理方向的核心变化是把测试时算力当作可编程资源：先决定探索结构，再用置信度决定裁剪。

- [dLLM 灵活性陷阱](rsi-2601-15165.html)（80分，ICML 2026）：Pass@k、解覆盖与 AR scaffold + GRPO 表明任意顺序生成可能压缩 dLLM 推理潜力。
- [PaCoRe](rsi-2601-05593.html)（76分，ACL 2026）：多轮并行探索、结论压缩和消息传递；作者报告 8B 模型 HMMT 2025 达 94.5%，预算边界仍关键。
- [ReBalance](rsi-2603-12372.html)（73分，ICLR 2026）：用置信度与方差识别过度/不足思考，再经隐藏状态引导平衡长度和准确率。
- [DeepConf](rsi-2508-15260.html)（72分，ICLR 2026）：局部置信度过滤、加权投票与在线早停，抑制 self-consistency 的边际浪费。
- [DEER](rsi-2504-15895.html)（72分，ICLR 2026）：监测转换点、诱导试验答案并置信早退，作者称可缩短 CoT 并提升准确率。
- [dLLM 采样策略学习](rsi-2512-09106.html)（70分，ICML 2026 Oral）：把解掩码顺序建模为 MDP，用轻量 Transformer policy 与 GRPO 替代手工启发式。

### Alignment · 对齐与理论

对齐从“标量偏好”扩展到可推理评价、过程监控、训练前移和防遗忘，评价对象从答案变为轨迹与先验。

- [RM-R1](rsi-2505-02387.html)（76分，ICLR 2026）：Chain-of-Rubrics 先推理后判断，蒸馏评审轨迹并用 GRPO 与可验证标签强化，三类 RM 基准自报最高提升 4.9%。
- [CoT-Control](rsi-2603-05706.html)（74分，ICML 2026）：13,000+ 任务测评模型按指令改变 CoT 的能力；低可控性反而短期利好 CoT 监控。
- [UDM-GRPO](rsi-2604-18518.html)（73分，ICML 2026 Spotlight）：以 clean sample 为 action，用 forward-process 重建轨迹，配 Reduced-Step 与 CFG-Free 稳定离散扩散 RL。
- [熵自适应微调](rsi-2601-02151.html)（71分，EMNLP 2026 Findings）：Top-K token 熵为 SFT 损失软门控，抑制冲突梯度并减轻通用能力退化。
- [对齐预训练](rsi-2601-10160.html)（70分，ICML 2026 Spotlight）：6.9B 受控实验显示，正向 AI 话语上采样降低错位，并部分穿过后训练。
- [P-GenRM](rsi-2602-12116.html)（69分，ICLR 2026 Oral）：结构化评价链、User Prototypes 与测试时用户级扩展，使个性化偏好可裁剪。

## 四、行业落地进展与主要瓶颈

开源/开放权重侧，[Gemma 4](rsi-2607-02770.html)（81分，arXiv）把原生多模态、思考模式与 KV Cache/MTP/QAT 合入模型族；[Kimi K3](rsi-2607-24653.html)（76分，arXiv）以 2.8T MoE、KDA 混合注意力和 1M 上下文 RL 推进开放权重前沿。大厂/报告路线则以 [NVIDIA 混合 Mamba-MoE](rsi-2606-15007.html)（73分，arXiv）的 550B-A55B、NVFP4、MTP 与多环境后训练为代表。现有公开论文与技术报告主要覆盖开放权重边界，不外推未公开的闭源工程细节。

1. **复现边界仍是第一瓶颈。** Qwen3.8-Flash-Next、Gemma 4、Kimi K3 等材料的完整实验或独立复现仍待核验，工程结论多停留在作者自报与局部正文。
2. **KV 稀疏缺少统一接口。** IndexCache 依赖跨层索引复用，TriAttention 依赖位置偏好，DeepSeek-V4.1-Flash 依赖 FP4 KV 与有界重放；换 backbone 后收益是否保持未知。
3. **测试时算力不可横向比较。** PaCoRe、DeepConf、DEER、ReBalance 的 token 预算、早停阈值与置信度定义不一，导致“准确率提升”难与成本对齐。
4. **价值评测缺真值锚。** RM-R1 用可验证标签，P-GenRM 用用户原型，EigenBench 用互评与 EigenTrust，但都保留自报与局部材料边界。

## 五、2027 年趋势预测与可证伪检验清单

1. **核心判断：超稀疏 KV 会成为模型卡字段，而非模块技巧。**  
   **2027 验证信号**：1M 上下文公开报告同时披露 indexer 成本、per-token KV 字节、吞吐/显存与质量差；[IndexCache](rsi-2603-12201.html)、[DeepSeek-V4.1-Flash](rsi-2609-19969.html)、[TriAttention](rsi-2604-04921.html) 出现第三方复现。  
   **证伪条件**：收益只在单模型或单任务出现，换注意力/量化方案后质量或延迟明显退化。

2. **核心判断：测试时算力必须预算化审计。**  
   **2027 验证信号**：[PaCoRe](rsi-2601-05593.html)、[DeepConf](rsi-2508-15260.html)、[DEER](rsi-2504-15895.html)、[ReBalance](rsi-2603-12372.html) 的后续工作公开 HMMT 2025/AIME/MATH 预算曲线和校准误差。  
   **证伪条件**：只报峰值准确率，或置信度裁剪以牺牲难题覆盖换取平均值。

3. **核心判断：GRPO 将分化为结构约束型奖励优化。**  
   **2027 验证信号**：[RM-R1](rsi-2505-02387.html)、[UDM-GRPO](rsi-2604-18518.html)、[P-GenRM](rsi-2602-12116.html)、[dLLM 采样策略学习](rsi-2512-09106.html) 的评价链、轨迹重建和解掩码策略在多基准复现。  
   **证伪条件**：评审链变长但判断不稳，收益只存在作者提示集或固定数据分布。

4. **核心判断：安全对齐从输出拒答转向过程可观测。**  
   **2027 验证信号**：[CoT-Control](rsi-2603-05706.html) 式任务集被复用，[对齐预训练](rsi-2601-10160.html) 与 [熵自适应微调](rsi-2601-02151.html) 同时报告对齐和遗忘曲线。  
   **证伪条件**：模型能遮蔽 CoT 却使监控失效，或防遗忘以对齐退化为代价。

5. **核心判断：MoE/混合注意力选择指标从训练 loss 转向推理账本。**  
   **2027 验证信号**：[MoE 推理最优稀疏性](rsi-2508-18672.html)、[Qwen3.8-Flash-Next](rsi-2608-30320.html)、[Kimi K3](rsi-2607-24653.html)、[NVIDIA 混合 Mamba-MoE](rsi-2606-15007.html) 类工作报告 Active FLOPs、TPP、KV 字节和延迟。  
   **证伪条件**：总参数和训练 loss 仍主导叙事，稀疏收益无法转化为 Agent 吞吐。

## 六、版本变更日志（Changelog）

- **v0.9 (2026-12-06)**：初稿基线；覆盖站内 48 篇论文、其中顶会 28 篇；建立 Architecture / Reasoning / Alignment 三段式框架与 2027 可证伪预测清单。
- **v0.91（2026-12-21）**：从 WeGen2 的原生像素建模到 WeMM 的多模态检索，用找图与改图拆解统一模型的评测边界。
- **v1.0 (计划 2026-12-31)**：年终收官计划；补齐 12 月末新增论文、汇总全年证据边界与可核验复现信号，升级至 v1.0 定稿并冻结年度路线判断。
