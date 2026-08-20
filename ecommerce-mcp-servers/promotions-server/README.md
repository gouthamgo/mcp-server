# Promotions & Discounts MCP Server

Discount codes, automatic promotions, and loyalty point maths. **10 tools.**

> Reference implementation: codes live in an in-memory `Map` and are lost on
> restart. One demo code (`SAVE20` — 20% off orders over $50) is seeded.
> No authentication — anything can mint or disable codes.
> See the [suite README](../README.md#maturity-reference-implementations).

## Tools

### `create_discount_code`
| Parameter | Type | | Notes |
|---|---|---|---|
| `code` | string | required | Must be unique |
| `type` | string | required | `percentage`, `fixed_amount`, `free_shipping` |
| `value` | number | required | Percent, or dollar amount |
| `minimumPurchase` | number | optional | Defaults to 0 |
| `maximumDiscount` | number | optional | Caps a percentage discount |
| `usageLimit` | number | optional | Total redemptions allowed |
| `usageLimitPerCustomer` | number | optional | Requires `customerId` at apply time |
| `startsAt` / `expiresAt` | string | optional | ISO dates |
| `restrictions` | object | optional | `customerTypes`, `productCategories`, `excludedProducts` |

### `validate_discount_code`
Check a code against a cart **without** consuming it. Requires `code` and
`cartTotal`; pass `customerId` to have per-customer limits checked.

Returns `{ valid: false, error }` rather than throwing, so it is safe to call on
customer input. Checks, in order: existence → status → `startsAt` → `expiresAt` →
`usageLimit` → per-customer limit → `minimumPurchase`.

On success returns `discountAmount` and `finalTotal`.

> `free_shipping` codes validate but compute a `discountAmount` of 0 — the
> shipping side of that logic is not implemented.
>
> `restrictions` and `cartItems` are stored and accepted but **not enforced**;
> category and product exclusions need implementing.

### `apply_discount`
Consume a redemption. Requires `code`, `orderId`, `orderTotal`. Pass
`customerId` to record per-customer usage — **without it, `usageLimitPerCustomer`
cannot be enforced.** Validates first and throws if the code is not usable.

### `get_discount_code` / `list_discount_codes` / `disable_discount_code`
Fetch one by `code`; list with optional `status` (`active`, `expired`,
`disabled`), `type`, `limit`, `offset`; disable sets status to `disabled`
(there is no re-enable tool).

### `create_automatic_discount`
Register a promotion that applies without a code. Requires `name`, `type`
(`buy_x_get_y`, `spend_x_get_y`, `bulk_discount`), `conditions`, and `value`.

> **Storage only.** This records the promotion; no tool evaluates automatic
> discounts against a cart yet.

### `calculate_loyalty_points`
Points earned for a purchase, by tier:

| Tier | Points per dollar |
|---|---|
| bronze | 1 |
| silver | 1.5 |
| gold | 2 |
| platinum | 3 |

Requires `customerId` and `orderTotal`; `customerTier` defaults to `bronze`.

### `redeem_loyalty_points`
Converts points to a discount at a fixed **100 points = $1**.

> Does not check whether the customer actually has the points, and does not
> decrement any balance — pair it with the
> [customer-management-server](../customer-management-server/)'s
> `update_loyalty_points` to make redemption real.

### `get_promotion_analytics`
Requires `startDate`, `endDate`; optional `code`. Returns code counts, total
usage, and the top 10 codes by redemptions.

> `estimatedDiscountValue` is `totalUsage × 25` — a placeholder constant, not a
> real sum. The date range is echoed but does not filter.

## Usage

```bash
npm install
node mcpServer.js
```

## License

MIT
