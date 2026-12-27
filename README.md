# <img src="docs/assets/hummingbird.svg" width="57" align="absmiddle" alt=""> <img src="public/wordmark.svg" width="183" align="absmiddle" alt="Agentic BI">

**[Open the interactive demo ↗](https://ericwu021.github.io/agentic-bi/)** · [Run locally](#run-locally) · [Connect your data](docs/data.md) · [Architecture](docs/architecture.md) · [Contribute](CONTRIBUTING.md)

Agentic BI Framework is an open-source TypeScript project for building analytics that teams can act on. An analyst can trace a number to its source, a field rep can commit to a plan, and a project team can keep the reasoning behind a decision.

**Try a weekend delivery pilot.** Search demand for camping lights is rising. Should the team spend more on that keyword if stores might run out?

| Workspace | Try it in your browser |
| --- | --- |
| **Replenishment** | [Enter an execution plan](https://ericwu021.github.io/agentic-bi/?view=replenish&tab=plans&entry=1) for two stores. Set listing and stockout targets, record actions and review progress. |
| **O2O** | Compare [keyword trends](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=keywords&month=2026-06) with [investment and cost ratios](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=investment&month=2026-06). Inspect a proposal in [smart work orders](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=orders) and record a decision. |
| **Project Mgt** | [Open a cross-functional project](https://ericwu021.github.io/agentic-bi/?view=q&project=availability&item=stock). Reply to the team, pin an output, vote on a version and [find the decision](https://ericwu021.github.io/agentic-bi/?view=q&tab=knowledge). |

The demo runs in your browser with fictional data. No sign-in, API key or database is required. Changes stay in your browser. Use fictional entries only.

[![O2O search terms with daily sparklines for popularity, investment and attributed cost ratio](docs/assets/keywords.png)](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=keywords&month=2026-06)

## Follow a decision

**1. Check the economics.** In [O2O](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=keywords&month=2026-06), open the trend for **camping light**. In June, $1,068.69 in search spend corresponded to $3,588.61 in 24-hour attributed sales, a 29.8% cost ratio. The blended ratio for all O2O investment was 12.78%. The two ratios use different denominators. Select **Review in work orders** to see what the team could test.

**2. Check supply.** [Open a plan](https://ericwu021.github.io/agentic-bi/?view=replenish&tab=plans&entry=1), choose **Maya Brooks** and select **Suggest targets & actions**. Edit the proposed targets and strategies, then save. The plan preserves the stores and metrics at entry so the rep can compare them with later results.

[![Execution plan entry with representative, scope, listing and stockout targets, strategies and a seven-day review date](docs/assets/replenishment.png)](https://ericwu021.github.io/agentic-bi/?view=replenish&tab=plans&entry=1)

**3. Decide who acts.** In [Smart work orders](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=orders), the channel team reviews bids and campaign spend. The field team reviews stock and coverage. Accept an action or explain a decline. Open a **Review due** order to compare the forecast with the outcome and record a lesson.

[![Shared work order board with campaign and store supply queues, work in progress, reviews and declines](docs/assets/work-orders.png)](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=orders)

**4. Keep the agreement.** In [Project Mgt](https://ericwu021.github.io/agentic-bi/?view=q&project=availability&item=stock), Growth, Field sales, Supply and Finance share a project. Move work between stages, discuss a blocker and pin a team message as a versioned output. Search **Knowledge** for `Thursday` to find the original discussion, attachment and operating rule.

[![Project Mgt showing stages, work items, accountable teammates, the current output and a threaded discussion](docs/assets/project-mgt.png)](https://ericwu021.github.io/agentic-bi/?view=q&project=availability&item=stock)

[Walk through the workflows, formulas and decision rules →](docs/workflows.md)

## Run locally

Use Node.js 26 and npm. The default configuration works without credentials.

```sh
git clone https://github.com/ericwu021/agentic-bi.git
cd agentic-bi
npm ci
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). To try your own data, start with the [four-file operational example](docs/data.md#run-the-operational-example). To check an answer in a terminal, run the following commands with the built-in data.

```sh
npm run data:check
npm run ask -- business "What drove the change in revenue?"
npm run ask -- replenish "Which locations should we restock first?"
```

## Check an answer

Open [Overview](https://ericwu021.github.io/agentic-bi/?view=business) and select **28D**. Expand **2 tool results → Revenue drivers**. Revenue increased from **$813,959.72** to **$967,947.42**. Packs contributed **$127,139.02** of the **$153,987.70** increase. That explains 82.6% of the arithmetic change. Establishing why customers bought more takes further evidence.

[![Overview with comparison dates, revenue breakdown, agent analysis and the tool results behind it](docs/assets/overview.png)](https://ericwu021.github.io/agentic-bi/?view=business)

Save the answer to [Notebook](https://ericwu021.github.io/agentic-bi/?view=notebook). In **Project Mgt**, open **Core output → From Notebook** to include the finding, its scope and tool evidence in a project.

The other reports have their own drill paths. Explore [store productivity](https://ericwu021.github.io/agentic-bi/?view=stores), [product movement](https://ericwu021.github.io/agentic-bi/?view=trace), [channel economics](https://ericwu021.github.io/agentic-bi/?view=omni) and [customer feedback](https://ericwu021.github.io/agentic-bi/?view=social).

## Build on the framework

| Layer | Where to start |
| --- | --- |
| Reports and calculations | [Report catalog](src/lib/catalog.ts), [metric evaluation](src/lib/data/source.ts) and [specialized views](src/lib/operations/reportViews.ts) |
| Data | [CSV contract](docs/data.md), [DuckDB snapshot](src/lib/data/duckSnapshotStore.ts) and [operational inputs](src/lib/operations/adapters.ts) |
| Agents and tools | [Agent loop](src/lib/agent/adHocAgentRun.ts), [optional model](docs/models.md) and [MCP guide](docs/mcp.md) |
| Workflows | [Execution plans](src/lib/operations/field.ts), [work orders](src/lib/operations/orders.ts) and [Project Mgt](src/lib/operations/q.ts) |
| State and access | [Command validation](src/lib/operations/engine.ts), [SQLite persistence](src/lib/operations/repository.ts) and [security policy](SECURITY.md) |

The local Next.js application exposes up to 23 read-only analytics tools via the Model Context Protocol (MCP). Workflow suggestions use local rules. Decisions stay in the workspace. No bid, purchase or shipment is sent to an external service. The member selector simulates teammates in one trusted workspace. A shared deployment needs authentication and access controls.

## Build with me

I built Agentic BI to keep the evidence, the decision and the outcome together. If your team handles a decision differently, [start a discussion](https://github.com/ericwu021/agentic-bi/discussions) with a fictional example. Bug reports with a small input and an expected result are especially useful. [Open an issue](https://github.com/ericwu021/agentic-bi/issues/new/choose) or [send a pull request](CONTRIBUTING.md).

[**Eric Wu**](https://github.com/ericwu021) · Creator and maintainer · [Apache License 2.0](LICENSE) · [Notices](NOTICE)
