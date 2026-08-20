# Payment Processing MCP Server

Payment intents, capture, refunds, and stored payment methods. **9 tools.**

> ⚠️ **This server does not process real payments.** It mimics the shape of the
> Stripe API but charges nothing, talks to no payment processor, and stores
> everything in memory. The `cardDetails` it accepts are **not** tokenized or
> encrypted — never send real card numbers to it. Wire up the actual Stripe SDK
> before handling money. See the [suite README](../README.md#maturity-reference-implementations).

## Payment lifecycle

```
create_payment_intent  →  requires_payment_method / requires_confirmation
        ↓ capture_payment
     succeeded
        ↓ refund_payment
   refunded (full)  |  succeeded with refundedAmount > 0 (partial)
```

## Tools

### `create_payment_intent`
Create an intent. Returns the intent plus a generated `clientSecret`.

| Parameter | Type | | Notes |
|---|---|---|---|
| `amount` | number | required | **In cents** (e.g. `7537` = $75.37) |
| `currency` | string | required | `USD`, `EUR`, … |
| `customerId` | string | optional | |
| `orderId` | string | optional | |
| `paymentMethodId` | string | optional | Supplying it starts the intent at `requires_confirmation` |
| `description` | string | optional | |
| `metadata` | object | optional | |

### `capture_payment`
Capture an intent, moving it to `succeeded`. Pass `amount` to capture less than
the authorized total. Errors if already captured, or if `amount` exceeds the
intent.

### `refund_payment`
Refund a `succeeded` payment. Omit `amount` for a full refund. Refunds are
cumulative and cannot exceed `capturedAmount - refundedAmount`. `reason` accepts
`duplicate`, `fraudulent`, or `requested_by_customer`.

### `get_payment`
Fetch an intent by `paymentIntentId`.

### `list_payments`
Filter by `customerId`, `status`, `startDate`, `endDate`, `limit`.

> Known inconsistency: a fully refunded payment gets status `refunded`, which is
> not one of the values in this tool's `status` enum, so it cannot be filtered for.

### `add_payment_method`
Store a payment method of type `card`, `bank_account`, or `paypal`. For cards,
only `last4`, `expMonth`, and `expYear` are retained; `brand` is **hardcoded to
`visa`** rather than detected. Setting `isDefault: true` clears the flag on the
customer's other methods.

### `list_payment_methods` / `delete_payment_method`
List by `customerId`; delete by `paymentMethodId`.

### `calculate_fees`
Estimate processing fees using a Stripe-like table:

| Type | Fee |
|---|---|
| `card` | 2.9% + $0.30 |
| `bank_account` | 0.8% |
| `paypal` | 3.4% |

Returns `fee`, a `feeBreakdown`, and `netAmount` (all in cents).

## Usage

```bash
npm install
node mcpServer.js
```

## License

MIT
