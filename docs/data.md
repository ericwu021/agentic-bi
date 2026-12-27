# Connect your data

Start with a file you can check by hand. The [orders example](../examples/orders.csv) has fourteen days and two products. It enables Overview with a seven-day comparison. Reports appear only when their input columns are present.

## Run the small example

1. Copy [.env.example](../.env.example) to `.env.local`. Keep the copy out of version control.
2. Set `BI_DATA_FILE=examples/orders.csv` and leave the other settings blank.
3. Run `npm run data:check` and start or restart the server with `npm run dev`.
4. Compare the two weeks in Overview. Revenue rises from **$700** to **$910**. The difference is **$210**, or **30%**. Select **Packs** to check the source of the increase.

To return to the built-in dataset, clear `BI_DATA_FILE` and restart. An unreadable or invalid CSV produces an error. It never silently switches to the sample.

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
| Instant delivery | `spend`, `visits` | The channel must include `Delivery`. Spend is in USD. Visits cover the same product, location, channel and day as orders. |
| Store potential | `capacity`, `visits` | Estimated order ceiling and visits must both be at least the order count. Capacity is an assumption. |
| Product flow | `shipped`, `received`, `traced` | One dispatch cohort at a time. Scans cannot exceed receipts, and receipts cannot exceed dispatches. |
| Market insights | `market` | USD sales for the entire segment including own revenue. Allocate the denominator once across disjoint segments. Repeating a market total on every product row inflates the denominator. |
| Replenishment | `listed`, `in_stock` | Binary flags for each eligible observation. An unavailable listed product counts as one stockout. |
| Social listening | `positive`, `negative`, `neutral` | Disjoint counts of mentions. The framework aggregates labels supplied upstream. |

Replenishment priorities use an illustrative score of 12 per product never listed in the selected period, 35 for a location with no listings, plus 90 times the highest product stockout fraction. Replace these weights with a validated policy in [replenish.ts](../src/lib/data/replenish.ts). The tool suggests locations for review. It has no order-writing capability.

## Storage and access

For other files, prefer an absolute path outside your checkout. The server reads the CSV at startup or first use and constructs an in-memory DuckDB snapshot. A changed file takes effect after restart. `BI_REPORTS=business,omni` limits the web workspace to available reports in that list. Grant [MCP access](mcp.md) separately. Do not put row-level private labels in a shared workspace.

Notebook entries live in `.agentic-bi/notes.sqlite` by default. Set `BI_NOTEBOOK_DIR` to a private, writable directory for a different location. Notes are keyed by dataset version. Keep the input file and its matching notebook together when making a backup.

The **Check a CSV** tool in Notebook works differently. It reads a small file in the current browser tab without replacing the dashboard snapshot. Use `blue|navy flask` to count rows that mention either color along with “flask”. The count covers the full file even when the preview is limited.
