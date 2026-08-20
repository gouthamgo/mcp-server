# Order Processing MCP Server

Order lifecycle management with fulfillment, tracking, and refunds. **10 tools.**

> Reference implementation: orders live in an in-memory `Map` and are lost on
> restart. One demo order (`1001`) is seeded. No authentication — anything can
> call `cancel_order` or `refund_order`. Tax is hardcoded at 9% and shipping
> defaults to $9.99; the `notifyCustomer` flags return a confirmation string but
> send no email.
> See the [suite README](../README.md#maturity-reference-implementations).

## Features

- **Order Creation**: Create orders with multiple items, shipping, billing
- **Order Search**: Find orders by customer, status, date range, amount
- **Status Management**: Update order status through the lifecycle
- **Fulfillment**: Mark orders as fulfilled with tracking information
- **Cancellation**: Cancel orders with optional refunds
- **Refunds**: Process full or partial refunds
- **Notes & History**: Track all changes and add notes
- **Metrics**: Calculate order metrics for reporting

## Order Statuses

- `pending`: Order created, awaiting processing
- `processing`: Order is being prepared
- `shipped`: Order has been shipped
- `delivered`: Order delivered to customer
- `cancelled`: Order cancelled
- `refunded`: Order refunded

## Available Tools

### create_order
Create a new order with items and shipping information.

### get_order
Get detailed information about a specific order.

### search_orders
Search and filter orders by various criteria.

### update_order_status
Update the status of an order through its lifecycle.

### fulfill_order
Mark order as fulfilled and add tracking information.

### cancel_order
Cancel an order with optional refund.

### refund_order
Process a full or partial refund for an order.

### add_order_note
Add internal or customer-visible notes to an order.

### get_order_history
View complete history of status changes for an order.

### calculate_order_metrics
Get metrics for orders in a date range.

## Installation

```bash
npm install
node mcpServer.js
```

## License

MIT
