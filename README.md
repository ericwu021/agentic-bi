# <img src="src/app/icon.svg" width="35" alt=""> Agentic BI Framework

**[Try the interactive demo ↗](https://ericwu021.github.io/agentic-bi/)**  ·  [Run locally](#run-locally)  ·  [Connect your data](docs/data.md)  ·  [Architecture](docs/architecture.md)  ·  [Contribute](CONTRIBUTING.md)

One set of metrics for dashboards, AI agents, and MCP clients.

Ask **“What drove the change in revenue?”** Open the evidence, inspect the dates and filters, then expand the category that contributed most. The chart, the answer and the external tool all use the same calculation.

[![Agentic BI showing a revenue comparison, a category breakdown and the two tool results behind an answer](docs/assets/overview.png)](https://ericwu021.github.io/agentic-bi/)

I built Agentic BI to make a recurring question easier to answer in a team meeting — *where did that number come from?* Each finding travels with its inputs, comparison window and tool results. The notebook keeps that evidence together with the discussion.

[**Eric Wu**](https://github.com/ericwu021) · Creator and maintainer

## Check one answer

The demo runs in your browser with synthetic data. It needs no account, API key or database.

1. Open [Overview](https://ericwu021.github.io/agentic-bi/?view=business) and select **28D**. On a narrow screen, tap **Ask**.
2. Expand **2 tool results → Revenue drivers**. Revenue rose from **$813,959.72** to **$967,947.42**, an increase of **$153,987.70**.
3. Expand **Packs** in the breakdown. Its increase of **$127,139.02** accounts for **82.6%** of the net change. This is an arithmetic contribution. Establishing why customers bought more takes further evidence.
4. Change the region or time window. The chart and the example analysis both update. Save a result to **Notebook**, add a comment and export the evidence as Markdown.

The public demo uses deterministic tools. The local application adds DuckDB, SQLite, a configurable model and a Model Context Protocol (MCP) server.

## Run locally

Use Node.js 26 and npm. The default configuration works without credentials.

```sh
git clone https://github.com/ericwu021/agentic-bi.git
cd agentic-bi
npm ci
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). To inspect the same numbers in a terminal, run these commands in the repository.

```sh
npm run data:check
npm run ask -- business "What drove the change in revenue?"
npm run ask -- replenish "Which locations should we restock first?"
```

## Explore the framework

| Start with | What you can change |
| --- | --- |
| [Report catalog](src/lib/catalog.ts) | Names, metrics, default questions, drill paths and required fields |
| [Metric calculations](src/lib/data/source.ts) | Ratios, units, denominator rules and how totals are evaluated |
| [Data adapters](docs/data.md) | Read a local CSV or implement a new source |
| [Agent loop](src/lib/agent/adHocAgentRun.ts) | Tool budgets, evidence capture and optional model interpretation |
| [Tool registry](src/lib/tools/registry.ts) | Give in-app agents and [MCP clients](docs/mcp.md) access to the same functions |
| [Notebook](src/lib/knowledge/notebook.ts) | Save findings, review evidence and discuss next steps |

Seven reports illustrate the same framework. Each link opens a working example.

| Report | Question to try |
| --- | --- |
| [Overview](https://ericwu021.github.io/agentic-bi/?view=business) | Which region gained the most revenue? |
| [Instant delivery](https://ericwu021.github.io/agentic-bi/?view=delivery) | Which category has the highest cost ratio? |
| [Store potential](https://ericwu021.github.io/agentic-bi/?view=stores) | Which location has the most open capacity? |
| [Product flow](https://ericwu021.github.io/agentic-bi/?view=trace) | Where is the trace rate lowest by region? |
| [Market insights](https://ericwu021.github.io/agentic-bi/?view=omni) | Which channel leads in market share? |
| [Replenishment](https://ericwu021.github.io/agentic-bi/?view=replenish) | Which locations should we restock first? |
| [Social listening](https://ericwu021.github.io/agentic-bi/?view=social) | Which product has the most negative mentions? |

## Use it with your team

Start with the [small CSV example](examples/orders.csv). Follow the [data contract](docs/data.md) to map one decision to a report. Read [how to add a metric](docs/architecture.md#add-a-metric), [connect a model](docs/models.md) or [call tools over MCP](docs/mcp.md).

The supplied server is a loopback-only, single-workspace reference application. Review [security and deployment boundaries](SECURITY.md) before connecting sensitive data or serving other users.

## Build with me

I welcome small, reproducible examples of questions that a dashboard or an agent gets wrong. Share the expected calculation with invented data, [open an issue](https://github.com/ericwu021/agentic-bi/issues/new/choose), or [send a pull request](CONTRIBUTING.md). The [test suite](tests) compares the browser and DuckDB paths and exercises report permissions, tool calls and the full user journey.

[Apache License 2.0](LICENSE) · [Notices](NOTICE)
