---
title: 3. pi-agent-core 包详解：Agent 真正运行起来的地方
description: pi-agent-core 包详解：Agent 状态、Agent Loop、工具调用、事件系统、消息队列与集成类型六项职责。
---

我们用一句话来定义pi-agent-core这个包：

**一个通用的 Agent 执行与控制内核，它以 Agent Loop 为核心，但还负责状态管理、工具执行、事件管理、消息队列、中断控制等工作。也就是说它既承担了harness核心中的loop，又负责runtime的相当一部分工作，**

这也就是我为什么之前的文章说，不用把harness，runtime等等内容区分的很清楚，每个项目的组织定义方式都是不一样的。

pi-agent-core这个包与 `pi-ai`、`pi-coding-agent` 的区别：

1.pi-ai 提供模型调用能力，相当于 Agent 与大模型之间的通信接口。

2.pi-agent-core 提供通用 Agent 执行机制，负责**驱动模型和工具持续协作**。

3.pi-coding-agent 在此基础上组装 Coding Agent 所需的上下文、工具、会话、扩展和交互能力。

**pi-agent-core 里面究竟有什么？**

![pi-agent-core 的组成](/cairn-notes/images/pi-architecture/05.webp)

Pi v1.8.0 的实际源码pi-agent-core由六个文件组成，我们来把它归纳为六项职责：

① **Agent：管理 Agent 状态**

**② Agent Loop：驱动 Agent 持续执行**

**③ Tool Calling：负责工具调用和执行**

**④ Event System：负责事件管理**

**⑤ Queues & Control：负责消息队列和运行控制**

**⑥ Integration & Types：负责接口、类型和通信适配**

**以下是具体解释：**

## 3.1 Agent：管理 Agent 状态

对应源码：**agent.ts**

它是 pi-agent-core 对外提供的主要对象，可以理解为一个 Agent 的控制中心。

它负责维护：

Model：当前使用什么模型。

Messages：当前对话历史。

Tools：当前有哪些可用工具。

运行状态：是否正在执行、是否正在流式输出。

事件订阅：允许外部程序监听 Agent 的执行过程。

消息队列：管理用户追加的指令。

例如：用户要求 Agent 阅读文件，Agent 会把用户请求加入消息历史，并启动执行；执行过程中，模型回复、工具调用结果也会持续更新到 Agent 的状态中。

这里要理解： Agent 不是 Agent Loop 本身，而是对底层 Agent Loop 的有**状态**封装。**这样外部应用就不需要自己维护整个 Agent 的消息、状态和执行控制。**

## 3.2 Agent Loop：驱动 Agent 持续执行

对应源码：**agent-loop.ts**

这是整个包**最核心的执行机制**，但不是整个包的全部。

它负责：

- 获取当前 Agent 上下文。

- 调用模型，接收流式响应。

- 判断模型是否返回 Tool Call。

- 对工具调用参数进行校验。

- 调度工具函数执行。

- 将工具执行结果加入消息历史。

- 再次请求模型，直到任务结束。

举个例子：用户说：帮我阅读 package.json 并修改配置

Agent Loop 请求模型，模型返回 read 工具调用，

Agent Loop 调度 read 工具，获得 package.json 内容，

结果写入消息历史，再次请求模型，模型返回 edit 工具调用，

Agent Loop 调度 edit 工具，再次请求模型，返回最终答案。

这里要特别注意：

**Agent Loop 不只是简单的 while 循环，它还负责模型响应处理、工具调用处理、执行控制、Steering 消息和后续任务调度。**

Pi v1.8.0 的 agent-loop.ts 还提供了 agentLoop()、agentLoopContinue() 等低层入口，以及 runToolCall() 工具执行入口。

## 3.3 Tool Calling：负责工具调用和执行

这一部分主要涉及**agent-loop.ts+types.ts**

这是很容易被忽略的一项职责。

很多人以为 Agent Loop 只负责请求模型，工具执行应该完全属于上层 Harness。实际上，**pi-agent-core 本身就实现了通用的工具调用机制**。

它负责：

工具识别：根据模型返回的工具名称找到对应工具

参数校验：验证模型提供的参数是否符合 Schema

执行调度：调用工具的 execute() 函数

执行控制：处理 AbortSignal 和工具执行过程

生命周期钩子：支持调用前、调用后的处理

结果处理：将工具执行结果转化为 Agent 消息

这里一定要区分： pi-agent-core 负责**工具调用机制和执行调度**，pi-coding-agent 负责提供 Coding 场景下具体的工具实现。例如： pi-agent-core 负责调用 read.execute()。pi-coding-agent 提供真正读取文件的 read 工具实现。这就像操作系统负责调度一个程序，而具体程序负责完成自己的业务工作。

**工具的调度在 agent-core，实现在 coding-agent；“执行”这个动作是 agent-core 发起的，“执行的效果”发生在 coding-agent 写的代码里。**

## 3.4 Event System：负责事件管理

## 这一部分主要涉及 agent.ts + agent-loop.ts + types.ts

Agent 运行过程中，会产生大量事件。

例如：

agent_start：Agent 开始执行，turn_start： 一轮模型交互开始， message_start ：消息开始

除此之外包括但是不限于：流式消息更新 ， 消息结束，工具开始执行，工具执行进度更新 ，工具执行结束 ，一轮交互结束，本次 Agent 运行结束

这些事件可以被外部程序订阅。

例如，`pi-coding-agent` （第三个包）可以监听这些事件，完成：终端 UI 更新，Session 消息持久化，Extension 生命周期处理，自动上下文压缩，执行状态展示等动作。

所以 Event System 的重要性在于：**它让 Agent 的内部执行过程能够被外部 Harness 感知和管理。**

## 3.5 Queues & Control：负责消息队列和运行控制

这一部分主要涉及**agent.ts+agent-loop.ts+ types.ts**

这一部分主要解决 Agent 正在执行任务时，如何接受新的指令，以及如何中断执行。（我相信这部分1很好理解，使用过agent的都知道，可以选择排队模式，回复完成以后再开始下一个任务，也可以选择直接中断当前任务开始下一个任务）

Pi 主要有两个重要队列：

Steering Queue（引导队列）例如： Agent 正在修改文件，你突然告诉它：等一下，不要修改这个文件，先检查另一个配置。这条新指令可以作为 Steering 消息，参与当前执行过程。

Follow-up Queue（后续任务队列）例如： Agent 正在完成当前任务，你又追加：完成后，再帮我运行测试。这条任务可以进入 Follow-up Queue，在当前响应自然结束后继续执行。

此外还有：

Abort：终止当前执行。

AbortSignal：向正在运行的模型请求或工具传递中断信号。

waitForIdle()：等待当前运行和相关事件处理完成。

这一部分让 Agent 不再是一个只能执行完任务才能接受下一条指令的简单程序，而是具有运行时控制能力的系统。

## 3.6 Integration & Types：负责接口、类型和通信适配

这一部分主要涉及**types.ts+stream-fn.ts+ proxy.ts+index.ts**

它们虽然没有 Agent Loop 那么显眼，但对于整个包的可复用性非常重要。

types.ts 定义 Agent、消息、工具、事件、上下文等接口

stream-fn.ts 提供默认模型流式调用函数

proxy.ts 提供代理模型流式通信的能力

index.ts 对外导出公共 API

这里要专门理解 `StreamFn` 的作用，但先澄清一个最容易卡住的地方：**它不是某个具体函数，而是函数的规范**。它只约定“接收模型、上下文和选项，返回一个事件流”这个形状，自己本身不做事。

真正做事的是符合这个形状的具体函数。`pi-agent-core` 不把任何厂商的请求逻辑写进循环，而是要求外部按这个可行式传入一个函数。因此循环只定义形状，不提供实现。

日常使用的实现是 `pi-ai` 的 `streamSimple`，它直接连接厂商。如果你的应用希望请求先经过自己的服务器做认证和密钥管理，就换成 `streamProxy`。

分工因此很清楚：循环决定**什么时候调用模型、传什么上下文、拿到结果怎么处理**；而**怎样把请求发给 Claude、GPT 还是 Gemini**，由那个被传入的函数负责。

好处是循环完全不需要识别底层细节：不知道当前使用哪个模型，也不知道请求经由哪台服务器，只负责调用并等待结果。

这种做法叫依赖注入：把模型调用能力作为参数交给 Agent，避免把它写死在循环里。还有一点：`StreamFn` 只定义了最小公共形状，某个实现如果多出配置（比如代理地址和 token），由包装层处理，循环不需要知道。

从这一小点就可以体会到Pi这个项目极强的工程能力。

## 3.7六项职责的协作关系

![六项职责的协作关系](/cairn-notes/images/pi-architecture/06.webp)

`pi-agent-core` 的六项职责并不是六个独立模块，而是围绕 Agent 执行过程协同工作的：

首先，Agent（agent.ts）负责管理模型、消息、工具和运行状态，为外部提供统一的操作入口；

随后，Agent Loop（agent-loop.ts）驱动整个执行循环，通过模型流接口请求 LLM、接收响应并判断下一步行动；如果模型返回 Tool Call，就由 **Tool Calling** 机制识别工具、校验参数、执行工具函数，并将结果写回消息历史，供下一轮模型推理使用；

与此同时，**Event System** 负责产生和分发 Agent 状态、消息及工具执行等事件，让外部应用能够感知执行过程；**Queues & Control** 负责处理用户追加指令、后续任务和中断请求，控制 Agent 的执行节奏；

最后，**Integration & Types** 通过统一的数据类型、StreamFn 和 Proxy，为模型通信及各模块协作提供接口契约。

它们共同形成一个完整的执行闭环：**Agent 管理状态，Agent Loop 驱动执行，Tool Calling 完成行动，Event System 反馈过程，Queues & Control 调节执行，Integration & Types 提供底层接口支撑。**

记住这六句话就够了：

1.**Agent（agent.ts）：** 管理 Agent 的状态、消息、模型和工具。

2.**Agent Loop（agent-loop.ts）：** 驱动 Agent 不断请求模型、处理响应和循环执行。

3.**Tool Calling（agent-loop.ts、types.ts）：** 负责识别、校验、调度和执行模型发出的工具调用。

4.**Event System（types.ts、agent.ts、agent-loop.ts）：** 负责产生和分发事件，让外部知道 Agent 正在做什么。

5.**Queues & Control（agent.ts、agent-loop.ts）：** 负责接收追加指令、安排后续任务和中断执行。

6.**Model Integration（types.ts、stream-fn.ts、proxy.ts）：** 通过可替换的 StreamFn 连接 `pi-ai`，实现模型流式调用。

**一句话串起来：Agent 管状态，Loop 驱动执行，Tool Calling 负责行动，Event System 反馈过程，Queues & Control 调节执行，Model Integration 连接模型。**

下面进入pi-coding-agent包。
