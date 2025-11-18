#!/usr/bin/env node

/**
 * Order Processing MCP Server
 *
 * Complete order lifecycle management for ecommerce platforms.
 * Features: Order creation, status updates, fulfillment, cancellation, refunds, and reporting.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

// In-memory order database
const orders = new Map();
let nextOrderId = 1001;

// Sample order
orders.set('1001', {
  id: '1001',
  orderNumber: 'ORD-1001',
  customerId: 'CUST-123',
  customerEmail: 'customer@example.com',
  status: 'pending',
  items: [
    {
      productId: '1',
      sku: 'TSHIRT-001',
      name: 'Classic Cotton T-Shirt',
      quantity: 2,
      price: 29.99,
      total: 59.98
    }
  ],
  subtotal: 59.98,
  tax: 5.40,
  shipping: 9.99,
  discount: 0,
  total: 75.37,
  shippingAddress: {
    name: 'John Doe',
    address1: '123 Main St',
    address2: 'Apt 4',
    city: 'New York',
    state: 'NY',
    zip: '10001',
    country: 'US',
    phone: '555-0123'
  },
  billingAddress: {
    name: 'John Doe',
    address1: '123 Main St',
    city: 'New York',
    state: 'NY',
    zip: '10001',
    country: 'US'
  },
  paymentMethod: 'credit_card',
  paymentStatus: 'paid',
  fulfillmentStatus: 'unfulfilled',
  trackingNumber: null,
  carrier: null,
  notes: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
});
nextOrderId = 1002;

// Tool definitions
const tools = [
  {
    name: "create_order",
    description: "Create a new order with items, shipping, and billing information",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string", description: "Customer ID" },
        customerEmail: { type: "string", description: "Customer email" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              productId: { type: "string" },
              sku: { type: "string" },
              name: { type: "string" },
              quantity: { type: "number" },
              price: { type: "number" }
            },
            required: ["productId", "sku", "name", "quantity", "price"]
          },
          description: "Order items"
        },
        shippingAddress: {
          type: "object",
          properties: {
            name: { type: "string" },
            address1: { type: "string" },
            address2: { type: "string" },
            city: { type: "string" },
            state: { type: "string" },
            zip: { type: "string" },
            country: { type: "string" },
            phone: { type: "string" }
          },
          required: ["name", "address1", "city", "state", "zip", "country"]
        },
        billingAddress: { type: "object" },
        discount: { type: "number", description: "Discount amount" },
        shippingCost: { type: "number", description: "Shipping cost" }
      },
      required: ["customerId", "customerEmail", "items", "shippingAddress"]
    }
  },
  {
    name: "get_order",
    description: "Get detailed information about an order",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" },
        orderNumber: { type: "string", description: "Order number (alternative to ID)" }
      }
    }
  },
  {
    name: "search_orders",
    description: "Search orders by customer, status, date range, etc.",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string", description: "Filter by customer ID" },
        customerEmail: { type: "string", description: "Filter by customer email" },
        status: {
          type: "string",
          enum: ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"],
          description: "Filter by order status"
        },
        paymentStatus: {
          type: "string",
          enum: ["pending", "paid", "failed", "refunded"],
          description: "Filter by payment status"
        },
        fulfillmentStatus: {
          type: "string",
          enum: ["unfulfilled", "partial", "fulfilled"],
          description: "Filter by fulfillment status"
        },
        startDate: { type: "string", description: "Start date (ISO format)" },
        endDate: { type: "string", description: "End date (ISO format)" },
        minTotal: { type: "number", description: "Minimum order total" },
        maxTotal: { type: "number", description: "Maximum order total" },
        limit: { type: "number", description: "Results limit (default: 50)" },
        offset: { type: "number", description: "Offset for pagination (default: 0)" }
      }
    }
  },
  {
    name: "update_order_status",
    description: "Update the status of an order",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" },
        status: {
          type: "string",
          enum: ["pending", "processing", "shipped", "delivered", "cancelled"],
          description: "New order status"
        },
        note: { type: "string", description: "Optional note about the status change" }
      },
      required: ["orderId", "status"]
    }
  },
  {
    name: "fulfill_order",
    description: "Mark an order as fulfilled and add tracking information",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" },
        trackingNumber: { type: "string", description: "Tracking number" },
        carrier: { type: "string", description: "Shipping carrier" },
        notifyCustomer: { type: "boolean", description: "Send notification to customer" }
      },
      required: ["orderId", "trackingNumber", "carrier"]
    }
  },
  {
    name: "cancel_order",
    description: "Cancel an order and optionally refund payment",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" },
        reason: { type: "string", description: "Cancellation reason" },
        refund: { type: "boolean", description: "Whether to refund payment" },
        notifyCustomer: { type: "boolean", description: "Send notification to customer" }
      },
      required: ["orderId", "reason"]
    }
  },
  {
    name: "refund_order",
    description: "Process a full or partial refund for an order",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" },
        amount: { type: "number", description: "Refund amount (omit for full refund)" },
        reason: { type: "string", description: "Refund reason" },
        notifyCustomer: { type: "boolean", description: "Send notification to customer" }
      },
      required: ["orderId", "reason"]
    }
  },
  {
    name: "add_order_note",
    description: "Add a note to an order",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" },
        note: { type: "string", description: "Note content" },
        isPublic: { type: "boolean", description: "Whether note is visible to customer" }
      },
      required: ["orderId", "note"]
    }
  },
  {
    name: "get_order_history",
    description: "Get the complete history of status changes for an order",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string", description: "Order ID" }
      },
      required: ["orderId"]
    }
  },
  {
    name: "calculate_order_metrics",
    description: "Calculate metrics for orders in a date range",
    inputSchema: {
      type: "object",
      properties: {
        startDate: { type: "string", description: "Start date (ISO format)" },
        endDate: { type: "string", description: "End date (ISO format)" }
      },
      required: ["startDate", "endDate"]
    }
  }
];

// Tool implementations
async function createOrder(args) {
  const {
    customerId,
    customerEmail,
    items,
    shippingAddress,
    billingAddress,
    discount = 0,
    shippingCost = 9.99
  } = args;

  const id = String(nextOrderId++);
  const orderNumber = `ORD-${id}`;

  // Calculate totals
  const subtotal = items.reduce((sum, item) => {
    const itemTotal = item.price * item.quantity;
    return sum + itemTotal;
  }, 0);

  const itemsWithTotals = items.map(item => ({
    ...item,
    total: item.price * item.quantity
  }));

  const tax = subtotal * 0.09; // 9% tax
  const total = subtotal + tax + shippingCost - discount;

  const now = new Date().toISOString();

  const order = {
    id,
    orderNumber,
    customerId,
    customerEmail,
    status: 'pending',
    items: itemsWithTotals,
    subtotal: parseFloat(subtotal.toFixed(2)),
    tax: parseFloat(tax.toFixed(2)),
    shipping: shippingCost,
    discount,
    total: parseFloat(total.toFixed(2)),
    shippingAddress,
    billingAddress: billingAddress || shippingAddress,
    paymentMethod: 'credit_card',
    paymentStatus: 'pending',
    fulfillmentStatus: 'unfulfilled',
    trackingNumber: null,
    carrier: null,
    notes: [],
    history: [{
      status: 'pending',
      timestamp: now,
      note: 'Order created'
    }],
    createdAt: now,
    updatedAt: now
  };

  orders.set(id, order);

  return {
    success: true,
    order
  };
}

async function getOrder(args) {
  const { orderId, orderNumber } = args;

  if (!orderId && !orderNumber) {
    throw new Error('Either orderId or orderNumber must be provided');
  }

  let order;
  if (orderId) {
    order = orders.get(orderId);
  } else if (orderNumber) {
    order = Array.from(orders.values()).find(o => o.orderNumber === orderNumber);
  }

  if (!order) {
    throw new Error('Order not found');
  }

  return order;
}

async function searchOrders(args) {
  const {
    customerId,
    customerEmail,
    status,
    paymentStatus,
    fulfillmentStatus,
    startDate,
    endDate,
    minTotal,
    maxTotal,
    limit = 50,
    offset = 0
  } = args;

  let results = Array.from(orders.values());

  if (customerId) {
    results = results.filter(o => o.customerId === customerId);
  }

  if (customerEmail) {
    results = results.filter(o => o.customerEmail === customerEmail);
  }

  if (status) {
    results = results.filter(o => o.status === status);
  }

  if (paymentStatus) {
    results = results.filter(o => o.paymentStatus === paymentStatus);
  }

  if (fulfillmentStatus) {
    results = results.filter(o => o.fulfillmentStatus === fulfillmentStatus);
  }

  if (startDate) {
    results = results.filter(o => o.createdAt >= startDate);
  }

  if (endDate) {
    results = results.filter(o => o.createdAt <= endDate);
  }

  if (minTotal !== undefined) {
    results = results.filter(o => o.total >= minTotal);
  }

  if (maxTotal !== undefined) {
    results = results.filter(o => o.total <= maxTotal);
  }

  const total = results.length;
  const paginatedResults = results.slice(offset, offset + limit);

  return {
    orders: paginatedResults,
    total,
    limit,
    offset,
    hasMore: offset + limit < total
  };
}

async function updateOrderStatus(args) {
  const { orderId, status, note } = args;

  const order = orders.get(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  const now = new Date().toISOString();

  order.status = status;
  order.updatedAt = now;

  if (!order.history) {
    order.history = [];
  }

  order.history.push({
    status,
    timestamp: now,
    note: note || `Order status changed to ${status}`
  });

  orders.set(orderId, order);

  return {
    success: true,
    order
  };
}

async function fulfillOrder(args) {
  const { orderId, trackingNumber, carrier, notifyCustomer = true } = args;

  const order = orders.get(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  const now = new Date().toISOString();

  order.status = 'shipped';
  order.fulfillmentStatus = 'fulfilled';
  order.trackingNumber = trackingNumber;
  order.carrier = carrier;
  order.updatedAt = now;

  if (!order.history) {
    order.history = [];
  }

  order.history.push({
    status: 'shipped',
    timestamp: now,
    note: `Order fulfilled with tracking ${trackingNumber} via ${carrier}`
  });

  orders.set(orderId, order);

  return {
    success: true,
    order,
    notification: notifyCustomer ? `Notification sent to ${order.customerEmail}` : null
  };
}

async function cancelOrder(args) {
  const { orderId, reason, refund = false, notifyCustomer = true } = args;

  const order = orders.get(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  if (order.status === 'delivered') {
    throw new Error('Cannot cancel delivered orders. Use refund_order instead.');
  }

  const now = new Date().toISOString();

  order.status = 'cancelled';
  order.updatedAt = now;

  if (refund) {
    order.paymentStatus = 'refunded';
  }

  if (!order.history) {
    order.history = [];
  }

  order.history.push({
    status: 'cancelled',
    timestamp: now,
    note: `Order cancelled: ${reason}${refund ? ' (refunded)' : ''}`
  });

  orders.set(orderId, order);

  return {
    success: true,
    order,
    refunded: refund,
    notification: notifyCustomer ? `Cancellation notice sent to ${order.customerEmail}` : null
  };
}

async function refundOrder(args) {
  const { orderId, amount, reason, notifyCustomer = true } = args;

  const order = orders.get(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  const refundAmount = amount || order.total;

  if (refundAmount > order.total) {
    throw new Error(`Refund amount ${refundAmount} exceeds order total ${order.total}`);
  }

  const now = new Date().toISOString();

  order.paymentStatus = refundAmount === order.total ? 'refunded' : 'partial_refund';
  order.status = 'refunded';
  order.refundAmount = refundAmount;
  order.updatedAt = now;

  if (!order.history) {
    order.history = [];
  }

  order.history.push({
    status: 'refunded',
    timestamp: now,
    note: `Refund processed: $${refundAmount.toFixed(2)} - ${reason}`
  });

  orders.set(orderId, order);

  return {
    success: true,
    order,
    refundAmount,
    notification: notifyCustomer ? `Refund confirmation sent to ${order.customerEmail}` : null
  };
}

async function addOrderNote(args) {
  const { orderId, note, isPublic = false } = args;

  const order = orders.get(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  const now = new Date().toISOString();

  const noteEntry = {
    content: note,
    isPublic,
    timestamp: now
  };

  order.notes.push(noteEntry);
  order.updatedAt = now;

  orders.set(orderId, order);

  return {
    success: true,
    note: noteEntry
  };
}

async function getOrderHistory(args) {
  const { orderId } = args;

  const order = orders.get(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  return {
    orderId,
    orderNumber: order.orderNumber,
    history: order.history || [],
    notes: order.notes || []
  };
}

async function calculateOrderMetrics(args) {
  const { startDate, endDate } = args;

  const ordersInRange = Array.from(orders.values()).filter(o => {
    return o.createdAt >= startDate && o.createdAt <= endDate;
  });

  const totalOrders = ordersInRange.length;
  const totalRevenue = ordersInRange.reduce((sum, o) => sum + o.total, 0);
  const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  const statusBreakdown = ordersInRange.reduce((acc, o) => {
    acc[o.status] = (acc[o.status] || 0) + 1;
    return acc;
  }, {});

  const fulfillmentBreakdown = ordersInRange.reduce((acc, o) => {
    acc[o.fulfillmentStatus] = (acc[o.fulfillmentStatus] || 0) + 1;
    return acc;
  }, {});

  return {
    period: { startDate, endDate },
    totalOrders,
    totalRevenue: parseFloat(totalRevenue.toFixed(2)),
    averageOrderValue: parseFloat(averageOrderValue.toFixed(2)),
    statusBreakdown,
    fulfillmentBreakdown
  };
}

// Initialize server
const server = new Server(
  {
    name: "order-processing-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;

    switch (name) {
      case "create_order":
        result = await createOrder(args);
        break;
      case "get_order":
        result = await getOrder(args);
        break;
      case "search_orders":
        result = await searchOrders(args);
        break;
      case "update_order_status":
        result = await updateOrderStatus(args);
        break;
      case "fulfill_order":
        result = await fulfillOrder(args);
        break;
      case "cancel_order":
        result = await cancelOrder(args);
        break;
      case "refund_order":
        result = await refundOrder(args);
        break;
      case "add_order_note":
        result = await addOrderNote(args);
        break;
      case "get_order_history":
        result = await getOrderHistory(args);
        break;
      case "calculate_order_metrics":
        result = await calculateOrderMetrics(args);
        break;
      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  } catch (error) {
    console.error(`Error executing ${name}:`, error);
    throw new McpError(
      ErrorCode.InternalError,
      `Tool execution failed: ${error.message}`
    );
  }
});

async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Order Processing MCP Server running on STDIO");
}

run().catch(console.error);
