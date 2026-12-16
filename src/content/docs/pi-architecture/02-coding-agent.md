---
title: 2. Coding Agent 整体架构
description: Coding Agent 的整体设计：三个核心包的职责分工，以及从用户提交任务到执行完成的全流程与两条核心路径。
---

![Coding Agent 整体架构](/cairn-notes/images/pi-architecture/02.webp)

Coding Agent是PI从0.1版本就坚持的核心部分，核心是三个包，**三个包共同完成一个 Coding Agent**：

1.pi-ai：解决如何与大模型通信，也就是把各家的通信协议统一起来，**让 Agent 能够调用不同的大模型**。

2.pi-agent-core: 解决 如何驱动 Agent 持续执行任务。

3.pi-coding-agent: 解决 如何把模型、Agent、工具、上下文和会话组织成一个完整的 Coding Agent 产品。

为了方便大家理解，我决定不一个包一个包依次讲解，先用一张图讲清楚从用户问题到最终执行完成的全流程

## 2.1 Coding Agent主链路执行全流程

![Coding Agent 主链路执行全流程](/cairn-notes/images/pi-architecture/03.webp)

整个 Pi Coding Agent 的执行流程可以概括为：

**① 用户通过 CLI 提交任务**，`pi-coding-agent` 作为应用级 Harness，负责准备 AgentSession、System Prompt、上下文、工具和会话；

**② 任务进入** `pi-agent-core`，由其中的 Agent 和 Agent Loop 驱动整个执行过程（核心）；

**③ 进入模型通信路径**，Agent Loop 将消息和工具定义交给 `pi-ai`，由它适配不同模型厂商的 API，向外部 LLM 发起请求并接收响应；

**④ 根据模型响应进入两条分支**：如果返回最终答案，就结束任务；如果返回 Tool Call，就由 `pi-agent-core` 负责工具调度，调用 `pi-coding-agent` 提供的工具实现，在文件系统、Shell 或外部工具环境中执行操作；

**⑤ 工具执行结果返回** `pi-agent-core`**，加入对话历史，再通过** `pi-ai` **发送给模型，形成“模型推理 → 工具执行 → 结果反馈 → 再次推理”的循环**；

**⑥ 任务完成后，由** `pi-coding-agent` **管理会话持久化和结果输出，将最终结果返回用户。**

**执行流程总结就是：pi-ai负责模型接入，**`pi-agent-core` **负责 Agent Loop、工具调度与执行控制，**`pi-coding-agent` **负责组装和管理完整的 Coding Agent Harness。**

## 2.2Coding Agent主链路的两条核心路径

在coding agent执行完一整个任务的流程中存在两条明显的路径：第一条路径（通信）负责让模型思考和返回指令，第二条路径（工具）负责把模型的指令变成真实操作。

**第一条是模型通信路径，负责让 Agent 思考和决策**：

`pi-coding-agent` 准备好任务上下文、消息和工具定义后，

交给 `pi-agent-core` 启动 Agent Loop，由 Agent Loop 调用 `pi-ai`，

`pi-ai` 将统一格式的请求转换为具体模型厂商的 API 请求，发送给外部 LLM，并将模型响应转换成统一格式返回；

**第二条是工具执行路径，负责将模型的决策转化为实际操作**：

当模型返回 Tool Call 时，`pi-agent-core` 的 Agent Loop 识别并调度对应工具，

调用由 `pi-coding-agent` 注册和提供的工具实现（例如 read、write、edit、bash），在文件系统、Shell 或外部工具环境中执行操作，再将执行结果返回给 Agent，加入对话历史。

随后 Agent Loop 再次通过 `pi-ai` 请求模型，模型根据工具结果继续推理或调用其他工具，直到返回最终答案。

**简单来说，模型通信路径解决的是“让模型思考并做出决策”，工具执行路径解决的是“把模型的决策付诸行动”，两条路径通过 Agent Loop 连接起来，形成持续运行的 Agent 执行闭环。**

**接下来我们进入三个包的逐个拆解（pi-ai,pi-agent-core,pi-coding-agent）**

## 2.3 pi-ai包: 让Agent能够使用不同的大模型

首先回答两个问题：

1.大家都知道各个模型厂商的API有差异，但是具体的差异到底是什么？

2.pi-ai 内部针对这些API的差异主要做了什么，让用户可以选择 Anthropic、OpenAI、Google 等不同模型，而上层 Agent 不需要针对每个模型编写一套完全不同的逻辑？（也就是不需要if provider = "openai"，else...，if provider ="anthropic", else........)

**第一个问题：各个模型厂商的API差异具体在哪里：**

不同厂商模型API的差异是多维度的，主要包括以下这些内容：

请求格式 ：消息结构、参数名称不同

响应格式： 返回内容和数据结构不同

Streaming ：流式事件格式不同

Tool Calling ：工具调用协议不同

认证方式： API Key、OAuth 等不同

Token 统计： Usage 字段及成本计算方式不同

**第二个问题：pi-ai 包内部针对这些API的差异主要做了什么**

一句话说，它做了协议归一化层：向上提供统一的模型调用接口，向下把每个协议适配到统一语义。

![pi-ai 协议归一化层](/cairn-notes/images/pi-architecture/04.webp)

把这张图从左到右读一遍，就是 pi-ai 具体所做的事：

1.上层 Agent 只调用统一接口，把 Model 与消息传进来，不写厂商分支；

2.统一入口先解析认证与地址，再按协议选择适配器；整个 pi-ai 容器就是图中所标注的“差异在这里被吸收”。

3.中间的协议适配器向下把请求翻译成各家厂商 API 要求的格式，向上把返回结果翻译回来，因此图下方的四张卡片正好对应这层翻译的四个产物：

统一请求契约，上层只提交一份消息与工具定义，各家字段由适配器转换；

统一事件流入，文本、思考、工具调用增量都收敛为同一套事件协议，并沿虚线作为“统一事件返回”送回上层；

统一认证入口，API Key、OAuth、环境变量由厂商声明、在入口一次解析；

统一用量与成本，各家 Token 字段先归一、再按模型价目表统一计价。

这样，**右侧厂商列里“消息、工具、流式各不相同”的差异被挡在适配器内部，上层始终只面对同一个 Model、同一种消息和同一种事件流**，换 Anthropic、OpenAI、Google 只需换 Model。

现在整个coding agent的主链路和架构清楚了，第一个包pi-ai也讲解清楚了，下面看第二个包pi-agent-core：
