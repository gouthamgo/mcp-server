# Analytics MCP Server

Sales reporting, product performance, funnels, and forecasting. **8 tools.**

> ⚠️ **Every tool in this server returns hardcoded sample data.** The date ranges,
> product IDs, and other filters you pass are echoed back in the response but do
> **not** affect the numbers returned — `get_sales_report` reports identical
> revenue for any range you give it.
>
> This server is useful as a **response-shape contract**: it shows what each
> analytics tool should return so you can build against the interface, then
> replace the bodies with real queries. Do not present its output as analysis.
> See the [suite README](../README.md#maturity-reference-implementations).

## Tools

### `get_sales_report`
Requires `startDate`, `endDate`; optional `groupBy` (`day`, `week`, `month`).
Returns a `summary` (total revenue, orders, unique customers, average order
value, revenue per customer) computed over three fixed sample days, plus
`dailyData`.

### `get_product_performance`
Requires `startDate`, `endDate`. Optional `productIds` to narrow to specific
products and `metrics` to pick fields (`views`, `conversions`, `revenue`,
`cart_adds`, `abandonment_rate`). Draws from two sample products.

The `productIds` and `metrics` filters *are* applied — to the sample set.

### `get_customer_analytics`
Requires `startDate`, `endDate`; optional `segmentBy` (`tier`,
`lifetime_value`, `order_count`, `location`). Returns fixed tier segments
(platinum/gold/silver/bronze) with counts and averages.

### `get_conversion_funnel`
Requires `startDate`, `endDate`. Returns a fixed five-stage funnel — visits →
product views → add to cart → checkout started → purchase completed — with
counts, percentages, and per-stage dropoff.

### `get_revenue_forecast`
Requires `periods`; optional `period` (`day`, `week`, `month`). Projects forward
from the sample average using a **hardcoded 5% compounding growth rate**, with a
confidence score that decays 2 points per period (floored at 60). This is not a
real statistical forecast.

### `get_top_products`
Requires `metric` (`revenue`, `units_sold`, `views`, `conversions`),
`startDate`, `endDate`; optional `limit`. Sorts the sample products by the
chosen metric. `units_sold` has no backing field in the sample data and
leaves the order unchanged.

### `get_cart_abandonment`
Requires `startDate`, `endDate`. Returns a fixed abandonment rate (46.67%),
recoverable value, and a static ranked list of reasons.

### `get_cohort_analysis`
Requires `cohortBy` (`month`, `quarter`) and `periods`. Returns two fixed
cohorts with retention curves and an average retention summary.

## Replacing the sample data

Each tool is a small `async function` at the top level of `mcpServer.js` reading
from the `sampleData` object. Swap those bodies for queries against your
warehouse while keeping the return shapes, and the tool contracts stay stable.

## Usage

```bash
npm install
node mcpServer.js
```

## License

MIT
