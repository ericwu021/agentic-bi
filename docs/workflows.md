# Workflows

[Open the demo](https://ericwu021.github.io/agentic-bi/) · [Connect operational data](data.md#run-the-operational-example) · [Read the code](../src/lib/operations)

The sample team runs a weekend delivery pilot. Growth wants to test search bids, Supply needs to confirm stock, Field sales checks store listings, and Finance wants to hold the media budget flat.

The sample sales snapshot ends on June 30, 2026. Operational deadlines follow the current day in UTC+8. The member selector lets you try different roles. The demo uses fictional data and saves changes in the current browser. To repeat a scenario, open [Data & access](https://ericwu021.github.io/agentic-bi/?view=access) and restore that workspace. Notebook entries are independent.

## Replenishment

[Enter an execution plan](https://ericwu021.github.io/agentic-bi/?view=replenish&tab=plans&entry=1) · [Review existing plans](https://ericwu021.github.io/agentic-bi/?view=replenish&tab=plans)

1. In the [store list](https://ericwu021.github.io/agentic-bi/?view=replenish), select **Maya Brooks**, filter to **Packs** and open a store note. Record a delivery window.
2. Choose **Write execution plan**. The filter determines the saved scope. Searching for a store changes the visible rows only. Check **View stores** and **Quarterly brand metrics**.
3. Enter a name, a listing target and strategy, and a stockout target and strategy. **Suggest targets & actions** proposes editable text using the scoped stores. Review every suggestion before saving.
4. Save and add a progress update. Reopen the plan to compare the current scope with the entry snapshot. The review date is seven calendar days after creation.
5. Save a review before ending the plan. The ended record is read-only. Create a follow-up to continue the work.

[![Representative, quarterly availability and filtered store list](assets/field.png)](https://ericwu021.github.io/agentic-bi/?view=replenish)

**Check the denominator.** Current listing is the share of eligible store–product pairs listed on the snapshot date. The quarterly product view counts stores with at least one listing in the available quarter. Its stockout rate uses unavailable listed days divided by eligible store-days. The plan summary combines the eligible store–product days. The **Analysis** tab uses the selected comparison window and a separate rate over listed observations. Supply a complete eligibility grid for meaningful comparisons.

## O2O investment and keywords

[Open June keywords](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=keywords&month=2026-06) · [Inspect investment](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=investment&month=2026-06)

Choose one month for daily points or multiple months for a monthly comparison. Open either sparkline next to **camping light**. Move the slider to compare dates, switch between popularity and cost, or open **View data** for the underlying observations. Export the trend as JSON.

| Measure | Calculation | June example |
| --- | --- | ---: |
| Total investment | Search + recommendations + campaign subsidies | $49,085.18 |
| Blended cost ratio | Total investment ÷ O2O sales | 12.78% |
| Search contribution | Search investment ÷ O2O sales | 7.36% |
| Search attributed cost ratio | Search investment ÷ 24-hour sales attributed to search | 43.7% |
| Keyword attributed cost ratio | $1,068.69 ÷ $3,588.61 for camping light | 29.8% |
| Keyword return on ad spend | Attributed sales ÷ keyword spend | 3.36× |

[![Investment by channel with cost ratios against total sales and attributed sales](assets/investment.png)](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=investment&month=2026-06)

The same sale may receive credit in multiple channels. Use O2O sales once for the blended denominator. Period ratios use totals. A missing ratio point indicates no spend or no attributed sales for that observation. The 7% reference is illustrative. Compare an intervention with a suitable holdout before attributing incremental sales to it.

The built-in O2O dashboard covers January through June. It extends the shared 56-day sample with synthetic daily history and prior-year observations. Delivery sales and spend match the shared facts where the periods overlap. A local CSV uses the supplied dates and observations.

## Smart work orders

[Open the decision board](https://ericwu021.github.io/agentic-bi/?view=delivery&tab=orders) · [Review the rules](../src/lib/operations/orders.ts)

1. Select a brand. **Campaigns** and **Store supply** each hold up to three proposals. The local rules rank candidates from the latest 30 days and prepare up to two reserves per queue. A decision frees a slot. The next candidate moves into that slot. The member selector uses the same records throughout the workspace.
2. Inspect the evidence, proposed action, seven-day sales range and cost change. A supply order also shows store stock and days of cover. When Replenishment is enabled, open the corresponding store scope.
3. Accept the proposal or decline with a reason and a note. **J / K** moves between orders. **A / D** opens the decision form. Confirm explicitly to record a decision. Use **All brands** for a combined progress view.
4. Record what happened. When the workspace is read, a local check can add a daily progress note to an active order. It identifies missing observations. The measurement window starts the day after the decision. A review becomes available after seven days of measurement and three days of reporting lag.
5. Try an existing **Review due** order. Compare actual sales and cost changes with the forecast. Record what a later proposal should take into account. Review a declined order in hindsight or end an active one early with a reason.

The **AI review** tab uses the selected filters. **Review in work orders** takes a keyword to the decision board, where the latest 30 days determine the proposed action. Forecasts, confidence values and recommendations are illustrative rules. Work orders change local records only.

## Q projects and knowledge

[Open Store readiness](https://ericwu021.github.io/agentic-bi/?view=q&project=availability&item=stock) · [Search knowledge](https://ericwu021.github.io/agentic-bi/?view=q&tab=knowledge)

- **Plan the project.** Choose the lead, functions, members and stages. Each stage can have work items and branches. Assign owners, record blockers or move an item under a different parent. A parked item retains its content and position outside active progress.
- **Discuss the evidence.** Reply to a teammate, use an @mention and check **Inbox** as the recipient. Attach a small text file. Ask `@SI` for a local summary based on the current work item.
- **Keep an output.** Pin a comment or open **Core output**. Draft from the discussion, revise the text, upload a version or include a saved Notebook analysis. Restoring a previous version creates a new revision and preserves the history.
- **Make the decision.** A project lead can approve a work item with a reason and cite a team message. Alternatively, start a vote on a specific output version. An open vote locks the output and voter list. The lead and assigned members each have a vote. A majority requires more than half of the entire list.
- **Recover the source.** Search `Thursday` in **Knowledge**. Filter for attachments, discussions, decisions or current outputs. Include earlier versions to see how the proposal evolved. **Open source** returns to the corresponding work item. Export a result with its citation.

[![Q knowledge search with a discussion attachment and its project, author, date and source](assets/knowledge.png)](https://ericwu021.github.io/agentic-bi/?view=q&tab=knowledge)

Votes apply to active work items and branches. They require an output and at least one eligible voter. Eligible overdue items can open a vote when the workspace is read. The window covers two weekdays in UTC+8, with no holiday calendar. A majority can pass early after everyone has voted. At the deadline a missed majority returns the item to discussion. A passed vote preserves the approved version. A stage progresses when its active work items pass.

## What runs where

The browser demo and the local server use the same [workflow transitions](../src/lib/operations/engine.ts). The browser uses local storage. The server serializes writes in SQLite. Both reject stale edits. Local rules do the planning, order preparation and discussion summaries. The optional [model connection](models.md) applies to analytical questions. The reference app has no scheduler, identity service, shared cloud inbox or external fulfillment integration. See the [security policy](../SECURITY.md) before using team data.
