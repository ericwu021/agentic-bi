# How the framework works

The report is the access boundary. The metric definition is the shared calculation. Tool results carry the scope needed to reproduce an answer.

```mermaid
flowchart LR
  CSV["Local CSV"] --> DB["DuckDB"]
  Sample["Synthetic facts"] --> DB
  Sample --> Memory["Browser memory"]
  DB --> Measures["Grouped observations"]
  Memory --> Measures
  Measures --> Board["Metric evaluation"]
  Board --> Views["Reports and drill-down"]
  Board --> Tools["Read-only tool registry"]
  Tools --> Agent["Local rules or model"]
  Tools --> MCP["MCP clients"]
  Agent --> Notes["Notebook and export"]
  CSV --> Facts["Validated observations and supplements"]
  Sample --> Facts
  Facts --> Reports["Operational reports"]
  Reports --> Actions["Plan or order decision"]
  Notes --> Projects["Project Mgt · Discussion, versions and decisions"]
  Actions --> Commands["Validate scope, data version and revision"]
  Projects --> Commands
  Commands --> State["Browser storage or SQLite"]
```

## Trace a question

Take “What drove the change in revenue?” on the sample Overview report.

1. [The catalog](../src/lib/catalog.ts) selects revenue, order count, units and average order value. The [scope parser](../src/lib/scope.ts) validates the window and dimensions. [Access checks](../src/lib/policy.ts) limit discovery and calls.
2. [DuckDB](../src/lib/data/duckSnapshotStore.ts) aggregates totals, calendar days and the product, location and channel hierarchies in a single grouped query. [The browser adapter](../src/lib/data/memory.ts) groups the same observations in memory.
3. [Metric evaluation](../src/lib/data/source.ts) computes ratios after aggregation. [The board](../src/lib/data/board.ts) aligns each day with the preceding window of equal length. A null indicates an unavailable observation or undefined ratio. A measured zero stays visible.
4. [The registry](../src/lib/tools/registry.ts) supplies the same report to the in-app agent and the MCP transports. The app locks tools to the active scope. MCP callers choose only permitted reports and validated arguments. Neither interface accepts SQL.
5. [The growth calculation](../src/lib/analysis/growth.ts) splits the revenue change. The agent records the input and output of each tool. [The notebook](../src/lib/knowledge/notebook.ts) saves a server-produced result when requested. The [exporter](../src/lib/knowledge/export.ts) includes the question, comparison, tool evidence and discussion.

### Check the arithmetic

Let `q` be units sold and `p` be revenue divided by units. Subscripts 0 and 1 indicate the previous and current periods.

| Contribution | Calculation | Sample |
| --- | --- | ---: |
| Volume | `(q1 − q0) × p0` | +$154,330.41 |
| Price and mix | `q1 × (p1 − p0)` | −$342.71 |
| Revenue change | Sum of the two contributions | +$153,987.70 |

The adapters add currency in integer cents. Volume rounds to the nearest cent, with half cents rounded away from zero. Price and mix take the remaining cents so the two amounts always add up to the revenue change. The price term includes shifts in product mix. The category breakdown is another way to partition the same change. Adding the category contributions to the price and volume contributions would count the increase twice.

## Trace a workflow

A user can make a decision in a workspace without granting an analytical tool write access.

1. [The server](../src/app/api/operations/route.ts) checks the report policy and selects the workspace. [Supplemental adapters](../src/lib/operations/adapters.ts) validate the roster, attribution and stock records needed for that view. The [browser entry point](../demo/operations.ts) uses only the built-in sample.
2. [Execution plans](../src/lib/operations/field.ts) freeze the representative, filters and baseline at entry. [O2O](../src/lib/operations/o2o.ts) reconciles investment with sales. [Work orders](../src/lib/operations/orders.ts) keep each brand's campaign and supply queues separate.
3. [Project Mgt](../src/lib/operations/q.ts) connects a project, its stages and work items to discussions and output versions. A vote binds to one version and a fixed voter list. A project lead can record a separate decision with a rationale. Knowledge search indexes the workspace records and preserves links to the source.
4. [The command engine](../src/lib/operations/engine.ts) validates each action and checks its data version and prior revision. A stale write returns a conflict. [SQLite](../src/lib/operations/repository.ts) serializes updates in a transaction. The browser uses the Web Locks API where available and stores the latest state on the site origin.
5. Opening a workspace evaluates due votes, new batches of work orders and progress checks. There is no unattended worker. Member switching simulates roles within one workspace. See the [interaction guide](workflows.md) for the user-visible behavior.

The [specialized views](../src/lib/operations/reportViews.ts) read validated facts from the same snapshot. The channel view calculates price and volume effects per channel and product before summing them. Overview calculates them on the full selected mix. Both reconcile to total revenue change. Their allocation between volume and price can differ.

## Add a metric

For example, a team might want units per order.

1. In [the catalog](../src/lib/catalog.ts), add a `unitsPerOrder` definition with a descriptive label, formula and a suitable numeric format. Include its ID in the target report's `keys`. Four metrics fit the default overview row.
2. In [evaluate](../src/lib/data/source.ts), use `unitsPerOrder: () => ratio(v('units'), v('orders'))`. Both inputs are already present in every report. For new raw measures, extend the [data contract](data.md), sample generator and report fields together.
3. Add the wording to [the local question matcher](../src/lib/agent/local.ts). The ranking and trend tools derive their allowed metric IDs from the report.
4. Test unequal group sizes, a zero denominator, a missing observation and a region filter. Check the report, the assistant and an MCP call against a hand calculation.

For two rows with 10 units in 2 orders and 10 units in 10 orders the correct combined average is 20 ÷ 12, approximately 1.67. Averaging the two row averages would produce 3.

## Implement a source

Implement [Source](../src/lib/data/source.ts). The metadata lists supported reports, dimensions, valid windows and a stable snapshot version. `select` returns additive observations at seven grains for each period. `gaps` returns the location-level inputs used by the prioritization tool. The [memory implementation](../src/lib/data/memory.ts) is the smallest complete adapter.

Bind filters as parameters and keep identifiers in reviewed code. Give the adapter only the read permissions it needs. A dataset snapshot is immutable during its process lifetime. The board cache holds up to 40 selections per snapshot. When adding tenant or row policies, partition snapshots and cache entries by access scope.

## Runtime boundaries

| Capability | Browser demo | Local server |
| --- | --- | --- |
| Data | Generated sample | Generated sample or validated CSV |
| Computation | In-memory adapter and workflow rules | DuckDB in memory and TypeScript on validated observations |
| Answers | Deterministic tools | Deterministic tools and optional model |
| Plans, orders and projects | Local rules and browser storage | Local rules and SQLite |
| External MCP | Connection guide | stdio or opt-in HTTP |

The static build imports a browser entry point with no server credentials. It rejects unexpected server modules and disables network connections from the application. [Browser tests](../tests/report-views.spec.ts) verify this behavior. Local access assumptions and deployment requirements are in [SECURITY.md](../SECURITY.md).
