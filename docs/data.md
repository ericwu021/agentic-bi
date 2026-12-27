# Connect your data

Start with a file you can check by hand. The [orders example](../examples/orders.csv) has fourteen days and two products. It enables Overview with a seven-day comparison. Reports appear only when their input columns are present.

## Run the small example

1. Copy [.env.example](../.env.example) to `.env.local`. Keep the copy out of version control.
2. Set `BI_DATA_FILE=examples/orders.csv` and leave the other settings blank.
3. Run `npm run data:check` and start or restart the server with `npm run dev`.
4. Compare the two weeks in Overview. Revenue rises from **$700** to **$910**. The difference is **$210**, or **30%**. Select **Packs** to check the source of the increase.

To return to the built-in dataset, clear `BI_DATA_FILE` and restart. An unreadable or invalid CSV produces an error. It never silently switches to the sample.

## Run the operational example

Use the following settings in `.env.local` to try both analytics and team workflows. The four files describe two stores, one product and fourteen days. Run `npm run data:check` and restart the server.

```dotenv
BI_DATA_FILE=examples/operations.csv
BI_STORE_FILE=examples/store-roster.csv
BI_CAMPAIGN_FILE=examples/investment.csv
BI_INVENTORY_FILE=examples/stock.csv
```

Open [Replenishment](http://127.0.0.1:3000/replenish) and select **Riley West** to create a plan for West Point. In [O2O](http://127.0.0.1:3000/delivery?tab=keywords), search for **lightweight pack**. There are two search terms. They account for the entire $112 in investment. The stock file reports zero Daypacks at West Point on the final day. The [decision board](http://127.0.0.1:3000/delivery?tab=orders) includes a supply proposal for that store. [Project Mgt](http://127.0.0.1:3000/q) starts with a blank project list for a new dataset.

| Input | Required columns and matching rule |
| --- | --- |
| [Observations](../examples/operations.csv) | The row contract below. An O2O observation has `channel=Delivery`. Workflows use `category` as the brand group. |
| [Store roster](../examples/store-roster.csv) | `location,rep,account,tag`. Supply exactly one row per location. Without this file, locations have no assigned rep. |
| [Attribution](../examples/investment.csv) | `day,product,channel,name,spend,attributed,impressions,clicks,popularity`. One row per day, product, channel and name. Choose `Search`, `Recommendations` or `Campaigns`. Use a keyword, plan or campaign as the name. |
| [Stock](../examples/stock.csv) | `day,location,product,on_hand`. At most one row per location and product on the dataset's last day. Match a Delivery observation and its `in_stock` flag when present. |

The three supplemental inputs are optional. Each is a UTF-8 CSV of up to 100,000 records and 20 MiB. Use the exact headers. For each day and product, the sum of attributed investment across all activities must match Delivery spend to the cent. Provide attributed sales within a 24-hour window in `attributed`. Counts are nonnegative integers. Clicks cannot exceed impressions. Popularity is an additive search measure supplied upstream. Without attribution, O2O still reports aggregate spend and sales. The application does not invent search terms, inventory or earlier periods for a CSV.

## Row contract

Use UTF-8 with a comma delimiter, a header, at most 100,000 data rows and at most 20 MiB. Each record represents one **UTC day × region × location × category × product × channel**. A location belongs to one region and a product to one category. Each order must contribute to exactly one row. Allocate multi-product baskets upstream or change the order metric before importing them.

| Required column | Meaning |
| --- | --- |
| `day` | Valid ISO calendar date, such as `2026-06-01` |
| `region`, `location` | Geographic grouping and unique location name |
| `category`, `product` | Product hierarchy with unique leaf names |
| `channel` | Mutually exclusive channel. Use `Delivery` for the delivery example |
| `revenue` | Nonnegative USD amount with at most two decimal places |
| `orders`, `units` | Nonnegative whole counts. Each order has at least one unit |

Provide at least 14 consecutive calendar days. A 14-day view requires 28 days of data, and a 28-day view requires 56. The latest date anchors every view. Enter explicit zero rows for known zero activity. A missing observation remains absent. If a subset has gaps, compare the row counts and daily details before interpreting a change.

Dimension names must contain 1–72 characters with at most 500 distinct labels per dimension. Numeric inputs have up to nine digits before the decimal point. Money fields are `revenue`, `market` and `spend`. Other measures are integers. Supply only listed columns and no empty fields.

## Optional measures

| View | Additional fields | Interpretation |
| --- | --- | --- |
| O2O | `spend`, `visits` | The channel must include `Delivery`. Spend is in USD. Visits cover the same product, location, channel and day as orders. |
| Store potential | `capacity`, `visits` | Estimated order ceiling and visits must both be at least the order count. Capacity is an assumption. |
| Product flow | `shipped`, `received`, `traced` | One dispatch cohort at a time. Scans cannot exceed receipts, and receipts cannot exceed dispatches. |
| Market insights | `market` | USD sales for the entire segment including own revenue. Allocate the denominator once across disjoint segments. Repeating a market total on every product row inflates the denominator. |
| Replenishment | `listed`, `in_stock` | Binary flags for each eligible observation. An unavailable listed product counts as one stockout. |
| Social listening | `positive`, `negative`, `neutral` | Disjoint counts of mentions. The framework aggregates labels supplied upstream. |

Replenishment priorities use an illustrative score of 12 per product never listed in the selected period, 35 for a location with no listings, plus 90 times the highest product stockout fraction. Replace these weights with a validated policy in [replenish.ts](../src/lib/data/replenish.ts). The tool suggests locations for review. It has no order-writing capability.

## Storage and access

For other files, prefer an absolute path outside your checkout. The server reads the CSV at startup or first use and constructs an in-memory DuckDB snapshot. A changed file takes effect after restart. `BI_REPORTS=business,omni` limits the web workspace to available reports in that list. Grant [MCP access](mcp.md) separately. Do not put row-level private labels in a shared workspace.

The [workflow engine](../src/lib/operations/engine.ts) saves plans, work orders and projects in `workspaces.sqlite`. By default each workflow uses the data version, relevant supplemental files and enabled report list to separate its records. To retain records across refreshes of the same local dataset, set `BI_WORKSPACE_ID` to a stable name of 1–64 letters, digits, underscores or hyphens before the first import. Keep store and product labels stable. Use different names for unrelated datasets. Changing this setting or the report list selects another workspace. Restart after replacing data and reload open tabs. The server checks the snapshot and record revision on each write.

Notebook entries live in `.agentic-bi/notes.sqlite` by default. Set `BI_NOTEBOOK_DIR` to a private, writable directory for both SQLite files. Notes are keyed by dataset version. Keep the input file and its matching notebook together when making a backup.

The **Check a CSV** tool in Notebook works differently. It reads a small file in the current browser tab without replacing the dashboard snapshot. Use `blue|navy flask` to count rows that mention either color along with “flask”. The count covers the full file even when the preview is limited.
