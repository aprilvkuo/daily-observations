> **动态演进专栏** · 当前版本 v0.91（更新于 2026-12-21，本次选读 2 篇；下文统计沿用 12 月 6 日基线，覆盖站内 40 篇真实论文，其中顶会 19 篇）· 计划于 2026 年底汇总收官更新至 v1.0 定稿
> 快速入口：[查看本赛道论文库](../papers.html?domain=embodied) ｜ [进入神经图谱视图](../papers.html?domain=embodied&view=graph)

## 12 月追踪｜看得更准，和学得更省，分别怎么测？

[360°-JEPA](rsi-2612-22573.html) 沿物理射线预测全景表征，[PEAR-Go](rsi-2612-29072.html) 把任务拆成可验证原子步骤，每轮思考超出配额才下调成功奖励。一个处理空间几何，一个降低强化学习成本。

**建议验证**　旋转同一张全景图，沿对应射线比较深度误差，检查视角变化有没有破坏几何判断。另在 LIBERO 仿真中固定成功率目标，比较达到目标所需的训练成本。仿真里省下的算力能否换来真机上的稳定操作，仍需实测。

论文摘要与作者报告（未经独立复现） · [360°-JEPA 原文](https://arxiv.org/abs/2612.22573) ｜ [PEAR-Go 原文](https://arxiv.org/abs/2612.29072)

## 一、2026 年度核心结论

口径：“共识”只指 2026 顶会标签或开源产物可核验，不冒称独立复现；站内多数论文仍标注以作者自报或局部正文为主。40 篇推荐分为最低 68 / 中位 74 / 均值 74.5 / 最高 88，证据等级 A39/B1；19 篇有标准顶会标签，2 篇为 Spotlight/Oral。

1. **共识｜动作解码收敛**：Flow Matching + Action Chunking 成为主轴；H1 Tag 中 Flow Matching 9、Action Chunking 5，H2 仍为 4/2。[MolmoAct2](rsi-2605-02881.html)（88分，CoRL 2026）把 KV 条件连续动作专家与自适应深度推理压向实时部署；[X-VLA](rsi-2510-10274.html)（85分，ICLR 2026）用软提示统一异构本体。争议：架构收敛不等于完整成绩复现。
2. **共识｜跨本体从“堆轨迹”转向动作接口**：[X-VLA](rsi-2510-10274.html)以软提示编码本体差异，[Being-H0.5](rsi-2601-12993.html)（77分，CoRL 2026）用 UniHand-2.0、统一动作空间与 MoT/MoF，自报 LIBERO 98.9%、RoboCasa 53.9%。争议：软提示与人类动作先验谁更可扩展，尚无同协议裁决。
3. **共识｜世界模型与动作策略合流**：[Fast-WAM](rsi-2603-16666.html)（84分，NeurIPS 2026）训练时建世界、推理时直出动作并自报 190ms；[LingBot-VA](rsi-2601-21998.html)（80分，RSS 2026）把视频动态与动作反演写成因果世界模型。争议：视频预测收益是否稳定转化为真机动作收益。
4. **共识｜部署指标升维**：[BitVLA](rsi-2506-07530.html)（80分，CoRL 2026 Spotlight）自报约 1.4GB 内存与 4.4× 加速；[RoboMME](rsi-2603-04639.html)（77分，ICML 2026 Oral）统一时间/空间/对象/程序记忆评测。争议：[Zetta ζ](rsi-2608-16590.html)与[GPT-6-Astra](rsi-2610-22471.html)显示高分基准仍不等于实用闭环。

## 二、2026 技术演进路线图（H1 → H2 重点变迁）

```mermaid
flowchart TD
  A["H1: VLA 堆数据与动作 token"] --> B["H1: Flow Matching 与 Action Chunking 收敛"]
  B --> C["H1-H2: 跨本体统一动作空间"]
  C --> D["H2: 世界模型与动作策略合流"]
  D --> E["H2: 实时端侧与执行期闭环"]
```

| 维度 | 2026 H1 主流 | 2026 H2 转向 | 代表论文 |
|---|---|---|---|
| 动作生成 | Flow Matching、Action Chunking 上位 | 主轴延续，KV Cache 控延迟 | [MolmoAct2](rsi-2605-02881.html)、[DynamicVLA](rsi-2601-22153.html) |
| 数据/本体 | 多源异构、软提示、本体提示 | 人类动作与统一动作空间 | [X-VLA](rsi-2510-10274.html)、[Being-H0.5](rsi-2601-12993.html) |
| 世界模型 | 视频预测、3D 重建、联合预测 | 训练世界、推理动作、长时上下文 | [Fast-WAM](rsi-2603-16666.html)、[DreamZero](rsi-2602-15922.html) |
| 评测部署 | 以成功率和自报表格为主 | 量化、延迟、记忆、失败模型 | [BitVLA](rsi-2506-07530.html)、[RoboMME](rsi-2603-04639.html)、[GPT-6-Astra](rsi-2610-22471.html) |

迁移原因很直接：H1 高频 Tag 是 Flow Matching 9、VLA 7、Action Chunking 5、Mixture-of-Transformers 5、World Model 4、KV Cache 3；H2 仍保留 Flow Matching 4、VLA 3、Action Chunking 2、KV Cache 2，但长尾转向 Memory-Guided Planning、Retryable Contact Primitive、Execution Trace、Failure Models、Physical Instruction Tuning。退潮的是“只堆数据、只报成功率、单一本体调参”；顶会分布中 CoRL 4，ICML/ICLR/NeurIPS 各 3，IROS/RSS 各 2，CVPR/ICRA 各 1，说明路线正在从训练技巧转向系统闭环。

## 三、核心细分方向与代表工作深析

按站内分布展开：vla 25 篇、world-model 11 篇、control 4 篇。

### VLA：视觉语言动作主干

VLA 已从“大 VLM 接动作头”进入动作接口竞争。[MolmoAct](rsi-2508-07917.html)（84分，ICRA 2026）拆成深度感知 token、2D 轨迹与动作 token；[MolmoAct2](rsi-2605-02881.html)（88分，CoRL 2026）加入 KV 条件连续动作专家与自适应深度推理；[X-VLA](rsi-2510-10274.html)（85分，ICLR 2026）和[Being-H0.5](rsi-2601-12993.html)（77分，CoRL 2026）分别用软提示、人类动作统一空间处理跨本体。部署与评测反向塑形架构：[BitVLA](rsi-2506-07530.html)（80分，CoRL 2026 Spotlight）走三值权重与蒸馏对齐；[RoboMME](rsi-2603-04639.html)（77分，ICML 2026 Oral）把历史依赖拆成四类任务。主线不是更大 VLM，而是动作空间、延迟与记忆共同定义策略。

### World Model：从视频预测到可执行先验

world-model 11 篇的共同问题是：预测未来如何变成控制。[Fast-WAM](rsi-2603-16666.html)（84分，NeurIPS 2026）保留训练期视频目标、推理时从 latent world representation 出动作；[LingBot-VA](rsi-2601-21998.html)（80分，RSS 2026）用因果自回归统一视频动态与动作反演；[DreamZero](rsi-2602-15922.html)（74分，CoRL 2026）把预训练视频扩散模型改成联合预测视频与动作的 WAM。另一支扩大表征与数据：[Cosmos 3](rsi-2606-02800.html)（79分，arXiv）以 MoT 统一语言、视觉、音频与动作；[DreamDojo](rsi-2602-06949.html)（76分，ICML 2026）用 44k 小时第一人称视频与连续 latent actions，蒸馏后自报 10.81 FPS；[PointWorld](rsi-2601-03782.html)（75分，CVPR 2026）把动作写成 3D 点流，并以 0.1s 推理接入 MPC。多数关键表格与独立复现仍待核验。

### Control：闭环、恢复与真机鸿沟

control 仅 4 篇，但直指最后一公里。[Zetta ζ](rsi-2608-16590.html)（78分，arXiv）冻结 VLA/WAM 基础策略，用代码 critic、恢复技能与验证门控形成执行期闭环，并在 LIBERO-Pro、RoboCasa 自报高分；[GPT-6-Astra](rsi-2610-22471.html)（74分，arXiv）以统一 ICL 与扩展步数协议评估 12 项具身基准、harness 和真机，判断能力跨阈值但落地未过关。更传统的策略路线并未消失：[GMT](rsi-2506-14770.html)（73分，IROS 2026）用自适应采样、Motion MoE 与师生蒸馏跟踪多类人形动作；[纯仿真 RL 让开源 27B 模型原生用机器人](rsi-2611-18562.html)（73分，arXiv）以 PEAR 在仿真中训练 27B 推理模型，自报无演示、无 harness 下的 LIBERO 提升与真机迁移。

## 四、行业落地进展与主要瓶颈

开源侧证据更可检查：[MolmoAct](rsi-2508-07917.html)开源权重、代码与数据集，[Cosmos 3](rsi-2606-02800.html)开源证据强，[X-VLA](rsi-2510-10274.html)有高关注与开源信号，[RoboMME](rsi-2603-04639.html)有官方代码。产业/大模型报告侧强在规模与系统集成：[Qwen-VLA](rsi-2605-30280.html)以 Qwen3.5-4B、DiT 动作专家和本体提示统一多任务；[Xiaomi-Robotics-1](rsi-2607-15330.html)用 10 万小时 UMI 真实轨迹；[GPT-6-Astra](rsi-2610-22471.html)覆盖 12 项基准与真机部署。公开材料未完整披露开源许可状态，故不臆断闭源边界。

1. **证据不对称**：[BitVLA](rsi-2506-07530.html)、[DreamDojo](rsi-2602-06949.html)等指标亮眼，但完整实验与独立复现仍待核验。
2. **真机闭环缺口**：[Zetta ζ](rsi-2608-16590.html)与[GPT-6-Astra](rsi-2610-22471.html)说明失败恢复、验证门控、长程执行比单次成功率更关键。
3. **实时预算未统一**：延迟、内存、FPS 分散在不同论文自报中；需要把 KV Cache、量化与动作 chunk 放在同一协议下比较。
4. **表示与训练效率分裂**：[VLAct](rsi-2608-27550.html)强调 backbone 可迁移，[Long-WAM](rsi-2610-10528.html)强调视觉历史，[LeanWAM](rsi-2612-02077.html)自报训练 GFLOPs 最多降 2.04×，[Cosmos Policy](rsi-2601-16163.html)统一控制、世界模型与价值函数；缺少共同基准把它们串起来。

## 五、2027 年趋势预测与可证伪检验清单

| 预测 | 核心判断 | 2027 验证信号 | 证伪条件 |
|---|---|---|---|
| 1 | Flow Matching + Action Chunking 成默认动作解码 | 第三方同协议复现 MolmoAct2/DynamicVLA，并同报延迟与成功率 | 离散 token 无 chunk 在真机延迟和成功率双胜 |
| 2 | 统一动作接口胜过纯数据堆叠 | X-VLA/Being-H0.5 式本体提示或动作空间开放，跨本体迁移可复现 | 无统一接口、仅扩轨迹仍在同协议显著更优 |
| 3 | WAM 从视频指标转向动作收益 | Fast-WAM/LingBot-VA/DreamDojo/DreamZero 给出完整表与真机闭环 | 视频预测指标上升但动作成功率不升 |
| 4 | 端侧预算进入主榜 | BitVLA 的 1.4GB/4.4× 被独立复现，RoboMME 记忆子项成标配 | 量化收益伴随成功率明显下降或只在作者环境成立 |
| 5 | 执行期 harness 成部署层 | Zetta ζ/GPT-6-Astra 在扰动真机公开失败日志与恢复日志 | 增益只在 LIBERO-Pro/RoboCasa 仿真中成立 |

## 六、版本变更日志（Changelog）

- **v0.9 (2026-12-06)**：初稿基线；覆盖站内 40 篇论文、其中顶会 19 篇，建立 VLA / World Model / Control 三段框架、H1→H2 路线图与 2027 可证伪预测清单。
- **v0.91（2026-12-21）**：结合 360°-JEPA 和 PEAR-Go，分别检验全景几何判断与机器人训练成本，区分仿真收益和真机表现。
- **v1.0 (计划 2026-12-31)**：年终收官计划；补齐 12 月末新增论文并回填完整基准表格、开源状态与真机协议核验结果，保留未收口争议清单并升级至 v1.0 定稿。
