# Shipping & Fulfillment MCP Server

Rate quotes, shipment creation, tracking, and address validation. **8 tools.**

> ⚠️ **No carrier is actually contacted.** Rates come from a hardcoded table,
> tracking numbers are randomly generated strings, and `labelUrl` points at a
> non-existent `example.com` URL. Address validation is a presence check that
> uppercases the input, not a real USPS/CASS lookup. Swap in EasyPost, Shippo, or
> direct carrier APIs before real use.
> See the [suite README](../README.md#maturity-reference-implementations).

## Built-in rate table

| Carrier | Base | Per lb | Transit days |
|---|---|---|---|
| `usps` | $5.99 | $1.50 | 5 |
| `ups` | $8.99 | $2.00 | 4 |
| `fedex` | $9.99 | $2.25 | 3 |
| `dhl` | $12.99 | $2.50 | 2 |

Cost is `base + (weight × perLb)`, multiplied by **2.5** when `from.country`
differs from `to.country`.

## Tools

### `calculate_shipping_rates`
Quote all four carriers, or a subset via `carriers`. Requires `from` and `to`
(each needing at least `zip` and `country`) and `package` (requires `weight` in
pounds). Results are sorted cheapest first.

### `create_shipment`
Create a shipment and "generate" a label. Requires `orderId`, `carrier`, `from`,
`to`, and `package`. Returns a `trackingNumber`, a placeholder `labelUrl`, the
computed `cost`, and an initial `pending` event.

### `get_shipment`
Fetch a shipment by `shipmentId`.

### `track_shipment`
Look up a shipment by `trackingNumber`. Only finds numbers this server
generated — external tracking numbers return "Tracking number not found".

### `cancel_shipment`
Void a shipment. Only works while status is `pending`.

### `update_shipment_status`
Append a tracking event. `status` accepts `pending`, `picked_up`, `in_transit`,
`out_for_delivery`, `delivered`, `exception`, `returned`. Optional `location`
and `note`.

### `estimate_delivery_date`
Estimate arrival from `carrier`, `fromZip`, `toZip`, and optional `shipDate`
(ISO string; defaults to now). **Skips weekends** when adding transit days.
An unparseable `shipDate` returns a clear validation error.

Note: `fromZip` and `toZip` are accepted but do not affect the result — transit
time depends only on the carrier.

### `validate_address`
Requires `address1`, `city`, `state`, `zip`, `country`. Returns
`valid: false` if any are missing, otherwise an uppercased `standardizedAddress`
and an always-empty `suggestions` array.

## Usage

```bash
npm install
node mcpServer.js
```

## License

MIT
