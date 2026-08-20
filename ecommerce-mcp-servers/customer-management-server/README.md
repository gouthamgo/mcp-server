# Customer Management MCP Server

Customer profiles, addresses, loyalty tiers, and segmentation. **9 tools.**

> Reference implementation: customers live in an in-memory `Map` and are lost on
> restart. One demo customer (`CUST-1000`, john.doe@example.com) is seeded.
> No authentication. See the [suite README](../README.md#maturity-reference-implementations).

## Tools

### `create_customer`
Create a new customer profile. Rejects duplicate emails.

| Parameter | Type | | Notes |
|---|---|---|---|
| `email` | string | required | Must be unique |
| `firstName` | string | required | |
| `lastName` | string | required | |
| `phone` | string | optional | |
| `address` | object | optional | Becomes the default shipping address |
| `preferences` | object | optional | `emailMarketing`, `smsMarketing`, `language`, `currency` |
| `tags` | array | optional | |

New customers start at `bronze` with 0 loyalty points.

### `get_customer`
Look up a customer by `customerId` **or** `email` (one is required).

### `search_customers`
Filter by `query` (matches email, first name, last name), `tags`, `tier`,
`minLifetimeValue`, `minOrderCount`. Paginate with `limit` / `offset`.

### `update_customer`
Update `email`, `firstName`, `lastName`, `phone`, `preferences`, or `tags`.
Requires `customerId`.

### `add_customer_address`
Add an address to a profile. Requires `customerId` and `address`
(`address1`, `city`, `state`, `zip`, `country`). Setting `isDefault: true`
clears the flag on the customer's other addresses.

### `update_loyalty_points`
Add (positive) or subtract (negative) points via `points`. **Recalculates the
tier automatically** on every call:

| Points | Tier |
|---|---|
| 1000+ | platinum |
| 500–999 | gold |
| 200–499 | silver |
| 0–199 | bronze |

### `update_customer_tier`
Set the tier directly to `bronze`, `silver`, `gold`, or `platinum`. Note that a
later `update_loyalty_points` call will overwrite this with the points-derived
tier.

### `get_customer_orders`
**Stub.** Returns an empty `orders` array and the message
`"Integration with order service required"`. Wire this to the
[order-processing-server](../order-processing-server/) to make it functional.

### `segment_customers`
Build a segment from a `criteria` object supporting `minOrderCount`,
`minLifetimeValue`, `tier`, `tags`, and `inactiveDays` (days since last order).
Returns `segmentSize` and the matching customers.

## Usage

```bash
npm install
node mcpServer.js
```

Claude Desktop:

```json
{
  "mcpServers": {
    "ecommerce-customers": {
      "command": "node",
      "args": ["/absolute/path/to/customer-management-server/mcpServer.js"]
    }
  }
}
```

## License

MIT
