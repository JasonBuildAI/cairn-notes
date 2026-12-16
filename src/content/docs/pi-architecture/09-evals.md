---
title: 9. Evals：Agent 评测体系
description: Pi 的 Evals 评测体系：评测用例定义、Pi Coding Agent Harness、评测执行层、Judge 评分与结果报告。
---

Evals部分主要就是Coding Agent 行为评测（Behavioral Evaluation）。技术基础是 Docker + vitest-evals。主要关注：Coding Agent 在实际任务和场景中，是否表现出预期的行为与能力。

区别于业内逐渐将eval设计为一个单独的评测仓库，**Pi 的核心 Agent 行为评测（Eval）主要就放在 Pi 主仓库内部**，它采用的是 Monorepo 内部 Package 的组织方式：

```
pi/
├── packages/
│   ├── ai/
│   ├── agent/
│   ├── coding-agent/
│   ├── durable/
│   └── evals/             ← Agent 行为评测
│       ├── evals/         ← 评测用例
│       ├── src/           ← Harness、Runner、Report
        └── docker/        ← Docker 评测环境
```

为什么放在主仓库Pi将其放在主仓库我认为主要有三个工程原因：

1.**评测需要紧密依赖被测对象。** Eval 需要直接使用 Pi 的 AgentSession、ModelRuntime、工具和配置。

2.**保证源码版本一致。** 修改 Coding Agent 后，可以直接使用同一仓库的源码进行评测，避免被测版本和评测版本不一致。

3.**方便持续验证。** Agent 的实现变化时，可以同步维护对应的 Eval 用例和评分规则。

当然它也不是所有内容都自己实现：

Eval 用例，Pi 专用 Agent Harness，Docker Runner、任务规划、报告来源于Pi 主仓库

而通用 Eval 执行与 Judge 框架来源于外部依赖 `vitest-evals`

而真实 Agent Session 数据来源于Pi Harness 运行时产生

也就是说，Pi 自己实现了适配自身 Agent 的评测体系，但复用了通用评测框架。

此外还有一个要注意的就是目前的eval是针对于Coding Agent Harness的评测，`packages/evals` **并没有为 Durable Harness 建立一套独立的 Agent 行为评测体系。因此我们接下来要学习的Pi评测体系也就是针对Coding Agent的评测体系**

**接下来我们来正式讲解Pi的Agent评测体系：**

首先来一句话定义：Pi v1.8.0 的 Agent 评测体系，本质上是一套基于真实 Coding Agent 执行任务、通过 Judge 评判任务结果，并利用隔离环境和对照实验衡量 Agent 行为表现的评测系统。它使用 `Vitest + vitest-evals` 组织评测用例，并通过自己的 Harness 将评测任务接入 Pi Coding Agent。

整体上有三类评测任务：

第一类Host Smoke，通过本机 Vitest，验证 Agent 的基本运行与响应

第二类Documentation Audit，通过本机运行 Agent，逐页审查，检查文档描述是否符合真实实现

第三类Documentation-lift Eval，通过Docker 双环境对照，衡量文档对 Agent 完成任务的帮助

**前两种主要是在指定环境中检查 Agent 的行为；第三种则通过 A/B 对照，专门测量文档提供与否对 Agent 表现的影响。**

它们不是三套完全独立的系统，而是共用 Pi Coding Agent Harness 和 Vitest Evals 的不同评测场景。

另外，`npm run eval` 默认先运行 Host Smoke，再运行 Documentation-lift；Documentation Audit 则通过单独的入口运行，并不会自动包含在这个默认流程里。

整个评测体系的主流程如下：

![评测体系主流程](/cairn-notes/images/pi-architecture/17.webp)

① 评测用例定义：定义任务场景、输入 Prompt、可用工具、预期结果及评分规则。

② Pi Coding Agent Harness：创建真实 AgentSession，接入模型、工具和独立工作空间，执行任务并收集运行数据。

③A Host 评测：本机执行 Smoke 和 Documentation Audit。

```
B Docker 对照评测：构建有文档和无文档两种环境，执行相同任务。
```

④ Judge 评分与结果整理：判断任务完成情况，配对对照结果，计算通过率变化，并统计 Token、耗时、工具调用和成本。

⑤ 评测报告与运行产物：保存评分、执行日志、Agent Session 和对照分析报告。

## 9.1 第一部分：评测用例定义

```
packages/evals/evals/
```

这一层解决的问题是：**到底要让 Agent 做什么任务？怎样才算完成任务？**

Pi 没有把所有评测逻辑写进一个庞大的评测脚本，而是把不同评测场景拆成独立的 Eval 文件。

主要有两种文件形式：

.eval.ts：普通 Host 评测

.docs.eval.ts：文档效果对照评测

另外，文档审查还有专门的 `documentation-audit.eval.ts`。

**一个评测用例包含什么？**

我们来看 v1.8.0 中真实存在的一个例子：

`extensions.docs.eval.ts`

它要验证的任务是：

让 Pi 创建一个工具扩展，里面包含一个 `hello` 工具。然后重新加载扩展，调用工具向 Bob 打招呼，最终得到：

```
Hello, Bob!
```

这个用例定义了三个重要内容：

**第一，任务场景**。要求 Agent 创建扩展、重新加载、调用工具。

**第二，预期行为**。不仅要求最终回答正确，还要求扩展没有错误，工具确实被正确调用。

**第三，评分规则。**

使用两个 Judge：

- `StructuredOutputJudge`：检查结构化结果，包括最终回答、扩展错误和工具返回值。

- `ToolCallJudge`：检查 Agent 是否调用了指定工具，以及传入参数是否正确。

这比单纯判断最终回答是否包含某句话更加严格。

**这一层的设计思想**

Eval 文件只负责描述：

- Agent 要完成什么任务。

- Agent 能使用什么工具。

- 任务完成后如何评分。

而不负责自己创建 Docker、调度所有任务、保存完整报告等工作。

这些复杂的执行机制交给后面的 Harness 和 Runner。

这是一个很重要的设计：

**评测场景与评测执行框架分离。**

## 9.2 第二部分Pi Coding Agent Harness

```
packages/evals/src/harness.ts
```

这是整个 Agent 评测体系非常核心的部分。

它解决的问题是：

**如何让 Vitest Evals 真正运行 Pi Coding Agent，而不是运行一个简单的模拟 Agent？**

Pi 自己实现了一套 Coding Agent Harness，并将其接入 `vitest-evals`。

它主要负责以下工作：

1.**模型与认证初始化**：读取指定的 Provider、Model 和对应认证信息，初始化模型运行环境。

2.**创建独立运行空间**：创建临时 Home、Agent 配置目录、Workspace 和 Session 目录。

3.**创建真实 AgentSession**：通过 Coding Agent 的 Session 服务创建真实会话，配置模型、工具、扩展和 Prompt。4.**执行评测任务**：接收 Eval 文件提供的 Prompt，驱动 Agent 执行任务，也支持多轮输入和重新加载。

5.**采集运行数据**：收集最终回答、Session、执行过程、Token 用量、工具调用、耗时和成本等数据。

依据 harness.ts 中的 ModelRuntime、SessionManager、createAgentSessionServices 和 createAgentSessionFromServices 等实现整理。

**为什么要创建独立运行环境？**

这里值得特别关注。

Harness 每次执行任务时，都会创建一个临时根目录，里面包括：

```
临时目录/
├── home/
├── workspace/
└── sessions/
```

这样做有几个目的：

**第一，避免不同评测任务互相影响。**

每次任务都有自己的工作空间和 Session。

**第二，避免读取开发者本机的 Agent 配置。**

使用独立的 Agent 配置目录，减少已有扩展、配置等对结果的干扰。

**第三，方便收集完整评测记录。**

每次运行都能够保存对应 Session，方便后续分析 Agent 到底执行了什么。

**Harness 不只是执行 Prompt**

这里有个值得建立的认知：

普通的模型调用可能只是：

```
输入 Prompt → 模型 → 输出文本
```

但 Pi 的 Harness 实际上是：

```
输入任务
   ↓
创建 AgentSession
   ↓
Agent 执行
   ↓
工具调用 / 扩展 / 多轮交互
   ↓
任务结束
   ↓
输出结果 + Session + 运行指标
```

因此，它**评测的是 Pi Coding Agent 的实际运行行为，而不只是模型单次回答的质量。**

**这也是为什么 Harness 是整个体系的核心连接层。**

## 9.3第三部分：评测执行层

```
packages/evals/src/
├── cli.ts
├── docker.ts
└── plan.ts
```

这一部分负责真正组织评测任务。

它分为两条执行路径。

**路径A**：**Host评测（也就是在主机上直接运行）**

它主要包含两类任务。

**① Smoke：基础运行冒烟测试**

它让 Agent 不使用任何工具，回答一个简单问题：

法国的首都是哪里？

然后检查：

- 是否正确回答 Paris。

- 是否出现运行错误。

- Provider 和 Model 是否正确。

- 是否产生合理的 Token 使用记录。

它的主要目的不是证明 Agent 很强，而是验证模型接入、Agent Harness 和评测执行链路能够正常工作。

**② Documentation Audit：文档一致性审查**

这项评测很有意思。

Pi 会遍历coding-agent/docs里面的md文档，让 Agent 逐页检查文档描述是否与真实源码实现一致。

Agent 可以使用：read，grep,find，ls

同时还定义了一个专门的提交工具，让 Agent 最后提交结构化审查结果。

结果有三种：

match:文档与实现一致

mismatch:文档与实现存在明确矛盾

inconclusive:证据不足，无法确定

评测还会检查 Agent 是否真正读取了对应文档和相关实现源码，而不是仅凭印象给出结论。

这里需要注意：Host 评测不是 Docker 完全不隔离。Harness 自己仍然会创建独立的临时运行空间，只是没有把整次评测放进 Docker 容器。

**路径 B：Documentation-lift A/B 对照评测**

这是整个 Pi v1.8.0 评测体系中最值得深入学习的部分。

它要解决的问题是：**提供文档到底能不能提高 Agent 完成任务的能力？**

Pi 没有简单地运行一次 Agent，然后根据主观判断得出结论，而是设计了一套 A/B 对照实验。

**第一步：构建两种运行环境**

控制组**without docs**

移除 Coding Agent 的 README、CHANGELOG、docs 和 examples，并移除默认 Prompt 中的文档路由部分。

实验组**with docs**

保留对应文档文件，使用原本的默认 Prompt。

两种环境使用相同的 Coding Agent 运行时和本地 Workspace 包。

主要实验变量是文档的可用性。

**第二步：发现评测案例并检查一致性**

Docker 两种环境创建之后，Pi 会分别发现其中的评测用例。

然后比较两边的评测案例集合。

为什么需要这一步？

因为 A/B 实验必须保证：

**两组执行的是同一批任务，而不是两组任务本身就不同。**

如果两个环境发现的案例不一致，评测就会终止，而不是继续计算一个不可靠的对照结果。

**第三步：生成任务执行计划**

接下来由 `plan.ts` 负责生成执行计划。

每个评测案例都会展开为：Case*Variant*Model*Run

例如，一个案例、一个模型、重复运行两次，就会形成：

一个case先without执行一次再with执行一次，第二次再反过来先with再without（为了减少固定执行顺序可能带来的偏差）

**第四步：每个任务在独立 Docker 容器中执行**

这一点非常重要。

Pi 并不是在同一个 Docker 容器里连续运行全部任务，而是：

**每一个任务执行单元都会启动一个全新的容器。**

这样可以避免：

- 上一次任务留下的文件影响下一次任务。

- 不同任务共享 Agent 配置。

- Session 和工作空间互相污染。

- Agent 直接读取评测器内部的评分逻辑。

源码还通过只读文件系统、临时可写目录以及非特权用户等措施加强隔离，并保护评测代码和 Judge 定义不被模型侧读取。

有一个边界需要注意：模型调用仍然需要网络访问 Provider，因此 Docker 隔离并不意味着完全断网。

## 9.4第四第五部分：Judge 评分与结果报告

对应源码：packages/evals/src/report.ts

前面三部分解决了：测试什么？Agent 怎么运行？任务怎么组织和执行？

最后就要解决：**怎么判断执行结果？如何比较两组数据？**

**Judge 如何评分？**

以之前的扩展任务为例。

Agent 完成任务之后，Judge 会检查：

1. 最终回答是否正确。

2. 扩展是否存在错误。

3. 工具是否真的被调用。

4. 工具参数和工具返回结果是否符合预期。

这些判断最后可以形成一个 0 到 1 的评分。

这里有一个重要细节：Pi 的评测并不是所有场景都使用同一种 Judge。

例如：

- Smoke 主要使用确定性的 Vitest 断言。

- Documentation Audit 使用结构化提交和执行过程检查。

- Docs-lift 使用 Structured Output Judge、Tool Call Judge 等评分器。

所以不要把整个评测体系简单理解为 LLM-as-a-Judge。

**如何计算 A/B 实验结果？**

Pi 将同一个 Case 在两个环境中的结果进行配对。

**A/B 评测结果计算**

**控制组**without_docs通过率80%

**实验组**with_docs通过率95%

Lift = 实验组通过率 − 控制组通过率 **= +15%**

（以上数字仅用于说明计算方式，不是 Pi 的实际评测结果。）

源码中的通过率计算规则是：评分达到 1 才计入通过率。

例如，0.8 分代表取得了一定程度的评分，但不算完全通过。

**Pi如何避免错误的评测结论？**

这里体现了 Pi 评测体系比较严谨的地方。

假设某个 Case：

- without_docs 成功评分。

- with_docs 执行失败。

Pi 不会直接拿一个有效结果和一个缺失结果计算 Lift。

它会把这组配对标记为 Blocked Pair。

出现缺失、重复、跳过、未完成、未评分或错误的结果，都可能导致配对失效。

如果某个评测集合存在被阻断的配对，Pi 就不会发布该集合的总体通过率和 Lift。

这能够避免因为执行失败或数据不完整，产生看似有效的评测结论。

**除了评分，还收集什么？**

Pi 还会记录运行过程中的其他指标例如：输入、输出 Token 消耗，工具调用次数，总执行耗时，估算费用，Agent 完整会话记录

因此，Pi 不仅关注 Agent 有没有完成任务，也关注完成任务所付出的成本和资源。

最后生成的评测产物会放在：

```
packages/evals/.eval/
```

其中包含：

- `protocol.json`：本次评测配置、模型、镜像和任务计划。

- `expected-runs.json`：预期执行的任务清单。

- `observations.jsonl`：实际执行结果。

- `sessions/`：Pi Session 记录。

- `report.json`：结构化评测报告。

- `report.txt`：可读的文本报告。

## 9.5总结Pi评测体系

1. **评测用例定义**：定义 Agent 要做什么任务，以及怎样判断完成。

2. **Coding Agent Harness**：创建真实 AgentSession，驱动 Agent 执行任务并收集数据。

3. **评测执行层**：通过 Host 或 Docker 环境组织和执行评测。

4. **Judge 评分层**：检查 Agent 的行为和任务结果，并形成评分。

5. **结果报告层**：整理执行数据，对照实验结果，分析 Agent 的表现变化。

**最终可以这样理解：Eval 定义任务，Harness 驱动 Agent，Runner 组织执行，Judge 判断结果，Report 汇总分析。**
