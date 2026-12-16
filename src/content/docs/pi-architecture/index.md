---
title: 一文读懂 Pi 架构设计：从零理解一个 Agent Harness
description: 从 Pi 1.8 源码出发，拆解一个成熟 Agent Harness 的整体架构、核心链路、配套能力包、Durable Harness 与评测体系。
---

PI是业内公认的极简Agent系统，也是国内外几乎所有教程推荐的必学项目。这篇文章我们的核心目的是：**通过拆解 Pi最新的1.8源码版本（2026年12月初发布），掌握一个成熟 Agent Harness 的设计方法，理解它如何组织 Runtime、Context、Tools、Execution Environment、Session、Extensions 和 Evaluation。**

什么是PI：**Pi 不是一个单独的 Agent Loop，而是一套从模型接入、Agent 执行，到工具、上下文、会话和用户交互的完整系统。** 我们要学习的是**这些模块如何协作**，而不仅仅是弄明白 Agent Loop。我们真正要学的是两部分，一是各个核心包是怎么运行的。二是各个模块之间是如何协作的最终变成一个完整的Agent系统的。

## 1. Pi 1.8 的整体架构

![Pi 1.8 的整体架构](/cairn-notes/images/pi-architecture/01.webp)

我们可以把整个PI划分为四个部分：

Coding Agent 主链路（重中之重，研究主线）

配套能力包（中等重要，适量学习）

独立的 Durable Harness 路线（了解一下）

测试评测体系（没有评测经验建议重点学习）

**第一，Coding Agent 主链路**，重点学习 `pi-ai`、`pi-agent-core` 和 `pi-coding-agent` 三个核心包，理解模型接入、Agent Loop、工具调度、上下文管理和会话持久化，掌握一个**完整 Coding Agent 的运行机制**；

**第二，配套能力包**，学习 `pi-mcp`、`pi-codemode`、`pi-schema`、`pi-telemetry`、`pi-tui` 等，理解 MCP 工具集成、代码执行、数据校验、可观测性和交互界面等工程能力；

**第三，独立的 Durable Harness 路线**，重点学习 `chord`、`pi-durable` 和 `pi-env`，理解持久化执行、任务恢复、状态管理以及远程执行环境，拓展对更复杂 Agent Harness 架构的认知；

**第四，测试评测体系**，研究项目的 `evals` 评测框架，理解如何通过任务设计、执行验证、结果判断和指标分析，评估 Agent 的任务完成能力、稳定性与可靠性。

通过这四个部分，可以从核心执行机制、工程配套能力、持久化架构和评测体系四个维度，系统理解 Pi 的 Agent Harness 设计。

为了方便理解学习，我们将四大部分拆分成以下十点进行讲解

1. [Pi 1.8 的整体架构](/cairn-notes/pi-architecture/)（当前章节）

2. [Coding Agent 整体架构](/cairn-notes/pi-architecture/02-coding-agent/)（第一部分）

3. [详解 pi-agent-core](/cairn-notes/pi-architecture/03-agent-core/)（第一部分）

4. [详解 pi-coding-agent](/cairn-notes/pi-architecture/04-coding-agent/)（第一部分）

5. [pi-coding-agent 的 AgentSession 详解](/cairn-notes/pi-architecture/05-agentsession/)（第一部分）

6. [Coding Agent Harness 总结](/cairn-notes/pi-architecture/07-coding-agent-harness-summary/)（第一部分）

7. [Coding Agent 的配套能力包](/cairn-notes/pi-architecture/06-capability-packages/)（第二部分）

8. [Durable Harness](/cairn-notes/pi-architecture/08-durable-harness/)（第三部分）

9. [Agent eval](/cairn-notes/pi-architecture/09-evals/)（第四部分）

10. [全文总结](/cairn-notes/pi-architecture/10-summary/)
