#!/usr/bin/env node

/**
 * Customer Management MCP Server
 *
 * Customer profiles, preferences, loyalty programs, and segmentation for ecommerce.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const customers = new Map();
let nextCustomerId = 1000;

// Sample customer
customers.set('CUST-1000', {
  id: 'CUST-1000',
  email: 'john.doe@example.com',
  firstName: 'John',
  lastName: 'Doe',
  phone: '555-0123',
  addresses: [
    {
      id: 'addr-1',
      type: 'shipping',
      isDefault: true,
      address1: '123 Main St',
      city: 'New York',
      state: 'NY',
      zip: '10001',
      country: 'US'
    }
  ],
  preferences: {
    emailMarketing: true,
    smsMarketing: false,
    language: 'en',
    currency: 'USD'
  },
  loyaltyPoints: 250,
  tier: 'silver',
  tags: ['vip', 'frequent-buyer'],
  lifetimeValue: 1250.00,
  orderCount: 15,
  averageOrderValue: 83.33,
  lastOrderDate: new Date().toISOString(),
  createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
  updatedAt: new Date().toISOString()
});
nextCustomerId = 1001;

const tools = [
  {
    name: "create_customer",
    description: "Create a new customer profile",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Customer email (unique)" },
        firstName: { type: "string" },
        lastName: { type: "string" },
        phone: { type: "string" },
        address: {
          type: "object",
          properties: {
            address1: { type: "string" },
            address2: { type: "string" },
            city: { type: "string" },
            state: { type: "string" },
            zip: { type: "string" },
            country: { type: "string" }
          }
        },
        preferences: {
          type: "object",
          properties: {
            emailMarketing: { type: "boolean" },
            smsMarketing: { type: "boolean" },
            language: { type: "string" },
            currency: { type: "string" }
          }
        },
        tags: { type: "array", items: { type: "string" } }
      },
      required: ["email", "firstName", "lastName"]
    }
  },
  {
    name: "get_customer",
    description: "Get customer profile by ID or email",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        email: { type: "string" }
      }
    }
  },
  {
    name: "search_customers",
    description: "Search customers by name, email, tags, or tier",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        tags: { type: "array", items: { type: "string" } },
        tier: { type: "string", enum: ["bronze", "silver", "gold", "platinum"] },
        minLifetimeValue: { type: "number" },
        minOrderCount: { type: "number" },
        limit: { type: "number" },
        offset: { type: "number" }
      }
    }
  },
  {
    name: "update_customer",
    description: "Update customer information",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string", description: "Customer ID" },
        email: { type: "string" },
        firstName: { type: "string" },
        lastName: { type: "string" },
        phone: { type: "string" },
        preferences: { type: "object" },
        tags: { type: "array", items: { type: "string" } }
      },
      required: ["customerId"]
    }
  },
  {
    name: "add_customer_address",
    description: "Add a new address to customer profile",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        address: {
          type: "object",
          properties: {
            type: { type: "string", enum: ["shipping", "billing"] },
            address1: { type: "string" },
            address2: { type: "string" },
            city: { type: "string" },
            state: { type: "string" },
            zip: { type: "string" },
            country: { type: "string" },
            isDefault: { type: "boolean" }
          },
          required: ["address1", "city", "state", "zip", "country"]
        }
      },
      required: ["customerId", "address"]
    }
  },
  {
    name: "update_loyalty_points",
    description: "Add or subtract loyalty points",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        points: { type: "number", description: "Points to add (positive) or subtract (negative)" },
        reason: { type: "string" }
      },
      required: ["customerId", "points"]
    }
  },
  {
    name: "update_customer_tier",
    description: "Update customer loyalty tier",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        tier: { type: "string", enum: ["bronze", "silver", "gold", "platinum"] }
      },
      required: ["customerId", "tier"]
    }
  },
  {
    name: "get_customer_orders",
    description: "Get order history for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" }
      },
      required: ["customerId"]
    }
  },
  {
    name: "segment_customers",
    description: "Segment customers based on behavior and attributes",
    inputSchema: {
      type: "object",
      properties: {
        criteria: {
          type: "object",
          properties: {
            minOrderCount: { type: "number" },
            minLifetimeValue: { type: "number" },
            tier: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            inactiveDays: { type: "number", description: "Days since last order" }
          }
        }
      },
      required: ["criteria"]
    }
  }
];

async function createCustomer(args) {
  const { email, firstName, lastName, phone, address, preferences, tags = [] } = args;

  const existingCustomer = Array.from(customers.values()).find(c => c.email === email);
  if (existingCustomer) {
    throw new Error(`Customer with email ${email} already exists`);
  }

  const id = `CUST-${nextCustomerId++}`;
  const now = new Date().toISOString();

  const customer = {
    id,
    email,
    firstName,
    lastName,
    phone: phone || null,
    addresses: address ? [{
      id: 'addr-1',
      type: 'shipping',
      isDefault: true,
      ...address
    }] : [],
    preferences: {
      emailMarketing: true,
      smsMarketing: false,
      language: 'en',
      currency: 'USD',
      ...preferences
    },
    loyaltyPoints: 0,
    tier: 'bronze',
    tags,
    lifetimeValue: 0,
    orderCount: 0,
    averageOrderValue: 0,
    lastOrderDate: null,
    createdAt: now,
    updatedAt: now
  };

  customers.set(id, customer);
  return { success: true, customer };
}

async function getCustomer(args) {
  const { customerId, email } = args;

  let customer;
  if (customerId) {
    customer = customers.get(customerId);
  } else if (email) {
    customer = Array.from(customers.values()).find(c => c.email === email);
  } else {
    throw new Error('Either customerId or email must be provided');
  }

  if (!customer) throw new Error('Customer not found');
  return customer;
}

async function searchCustomers(args) {
  const { query, tags, tier, minLifetimeValue, minOrderCount, limit = 50, offset = 0 } = args;

  let results = Array.from(customers.values());

  if (query) {
    const lowerQuery = query.toLowerCase();
    results = results.filter(c =>
      c.email.toLowerCase().includes(lowerQuery) ||
      c.firstName.toLowerCase().includes(lowerQuery) ||
      c.lastName.toLowerCase().includes(lowerQuery)
    );
  }

  if (tags && tags.length > 0) {
    results = results.filter(c => tags.some(tag => c.tags.includes(tag)));
  }

  if (tier) {
    results = results.filter(c => c.tier === tier);
  }

  if (minLifetimeValue) {
    results = results.filter(c => c.lifetimeValue >= minLifetimeValue);
  }

  if (minOrderCount) {
    results = results.filter(c => c.orderCount >= minOrderCount);
  }

  const total = results.length;
  return {
    customers: results.slice(offset, offset + limit),
    total,
    limit,
    offset,
    hasMore: offset + limit < total
  };
}

async function updateCustomer(args) {
  const { customerId, ...updates } = args;

  const customer = customers.get(customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  Object.assign(customer, updates, { updatedAt: new Date().toISOString() });
  customers.set(customerId, customer);

  return { success: true, customer };
}

async function addCustomerAddress(args) {
  const { customerId, address } = args;

  const customer = customers.get(customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  const addressId = `addr-${customer.addresses.length + 1}`;
  const newAddress = {
    id: addressId,
    type: 'shipping',
    isDefault: false,
    ...address
  };

  if (address.isDefault) {
    customer.addresses.forEach(addr => addr.isDefault = false);
  }

  customer.addresses.push(newAddress);
  customer.updatedAt = new Date().toISOString();
  customers.set(customerId, customer);

  return { success: true, address: newAddress };
}

async function updateLoyaltyPoints(args) {
  const { customerId, points, reason } = args;

  const customer = customers.get(customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  customer.loyaltyPoints += points;
  customer.updatedAt = new Date().toISOString();

  // Auto-update tier based on points
  if (customer.loyaltyPoints >= 1000) customer.tier = 'platinum';
  else if (customer.loyaltyPoints >= 500) customer.tier = 'gold';
  else if (customer.loyaltyPoints >= 200) customer.tier = 'silver';
  else customer.tier = 'bronze';

  customers.set(customerId, customer);

  return {
    success: true,
    loyaltyPoints: customer.loyaltyPoints,
    tier: customer.tier,
    reason
  };
}

async function updateCustomerTier(args) {
  const { customerId, tier } = args;

  const customer = customers.get(customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  customer.tier = tier;
  customer.updatedAt = new Date().toISOString();
  customers.set(customerId, customer);

  return { success: true, tier };
}

async function getCustomerOrders(args) {
  const { customerId, limit = 20, offset = 0 } = args;

  const customer = customers.get(customerId);
  if (!customer) throw new Error(`Customer ${customerId} not found`);

  // In a real implementation, this would query the orders database
  return {
    customerId,
    orders: [],
    total: customer.orderCount,
    message: "Integration with order service required"
  };
}

async function segmentCustomers(args) {
  const { criteria } = args;
  const { minOrderCount, minLifetimeValue, tier, tags, inactiveDays } = criteria;

  let results = Array.from(customers.values());

  if (minOrderCount) {
    results = results.filter(c => c.orderCount >= minOrderCount);
  }

  if (minLifetimeValue) {
    results = results.filter(c => c.lifetimeValue >= minLifetimeValue);
  }

  if (tier) {
    results = results.filter(c => c.tier === tier);
  }

  if (tags && tags.length > 0) {
    results = results.filter(c => tags.some(tag => c.tags.includes(tag)));
  }

  if (inactiveDays) {
    const cutoffDate = new Date(Date.now() - inactiveDays * 24 * 60 * 60 * 1000).toISOString();
    results = results.filter(c => !c.lastOrderDate || c.lastOrderDate < cutoffDate);
  }

  return {
    segmentSize: results.length,
    customers: results,
    criteria
  };
}

const server = new Server(
  { name: "customer-management-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    switch (name) {
      case "create_customer": result = await createCustomer(args); break;
      case "get_customer": result = await getCustomer(args); break;
      case "search_customers": result = await searchCustomers(args); break;
      case "update_customer": result = await updateCustomer(args); break;
      case "add_customer_address": result = await addCustomerAddress(args); break;
      case "update_loyalty_points": result = await updateLoyaltyPoints(args); break;
      case "update_customer_tier": result = await updateCustomerTier(args); break;
      case "get_customer_orders": result = await getCustomerOrders(args); break;
      case "segment_customers": result = await segmentCustomers(args); break;
      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }

    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (error) {
    throw new McpError(ErrorCode.InternalError, `Tool execution failed: ${error.message}`);
  }
});

async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Customer Management MCP Server running");
}

run().catch(console.error);
