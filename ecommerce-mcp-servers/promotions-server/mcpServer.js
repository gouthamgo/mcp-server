#!/usr/bin/env node

/**
 * Promotions & Discounts MCP Server
 *
 * Discount codes, promotions, automatic discounts, and loyalty rewards for ecommerce.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const promotions = new Map();
const discountCodes = new Map();
let nextPromoId = 1;

// Sample discount code
discountCodes.set('SAVE20', {
  code: 'SAVE20',
  type: 'percentage',
  value: 20,
  minimumPurchase: 50,
  maximumDiscount: null,
  usageLimit: 100,
  usageCount: 45,
  startsAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
  expiresAt: new Date(Date.now() + 23 * 24 * 60 * 60 * 1000).toISOString(),
  status: 'active',
  restrictions: {
    customerTypes: ['all'],
    productCategories: [],
    excludedProducts: []
  },
  createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
});

const tools = [
  {
    name: "create_discount_code",
    description: "Create a new discount code",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Discount code (e.g., SAVE20)" },
        type: {
          type: "string",
          enum: ["percentage", "fixed_amount", "free_shipping"],
          description: "Type of discount"
        },
        value: { type: "number", description: "Discount value (percentage or fixed amount)" },
        minimumPurchase: { type: "number", description: "Minimum purchase amount" },
        maximumDiscount: { type: "number", description: "Maximum discount amount (for percentage)" },
        usageLimit: { type: "number", description: "Total usage limit" },
        usageLimitPerCustomer: { type: "number", description: "Usage limit per customer" },
        startsAt: { type: "string", description: "Start date (ISO format)" },
        expiresAt: { type: "string", description: "Expiration date (ISO format)" },
        restrictions: {
          type: "object",
          properties: {
            customerTypes: {
              type: "array",
              items: { type: "string" },
              description: "Customer types (all, new, returning, vip)"
            },
            productCategories: { type: "array", items: { type: "string" } },
            excludedProducts: { type: "array", items: { type: "string" } }
          }
        }
      },
      required: ["code", "type", "value"]
    }
  },
  {
    name: "validate_discount_code",
    description: "Validate a discount code for a cart",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        customerId: { type: "string" },
        cartTotal: { type: "number" },
        cartItems: {
          type: "array",
          items: {
            type: "object",
            properties: {
              productId: { type: "string" },
              category: { type: "string" },
              price: { type: "number" }
            }
          }
        }
      },
      required: ["code", "cartTotal"]
    }
  },
  {
    name: "apply_discount",
    description: "Apply a discount code to an order",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        orderId: { type: "string" },
        orderTotal: { type: "number" },
        customerId: { type: "string", description: "Required to enforce per-customer usage limits" }
      },
      required: ["code", "orderId", "orderTotal"]
    }
  },
  {
    name: "get_discount_code",
    description: "Get details of a discount code",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" }
      },
      required: ["code"]
    }
  },
  {
    name: "list_discount_codes",
    description: "List all discount codes with filtering",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["active", "expired", "disabled"],
          description: "Filter by status"
        },
        type: { type: "string", description: "Filter by discount type" },
        limit: { type: "number" },
        offset: { type: "number" }
      }
    }
  },
  {
    name: "disable_discount_code",
    description: "Disable a discount code",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" }
      },
      required: ["code"]
    }
  },
  {
    name: "create_automatic_discount",
    description: "Create an automatic discount (applies without code)",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        type: { type: "string", enum: ["buy_x_get_y", "spend_x_get_y", "bulk_discount"] },
        conditions: {
          type: "object",
          description: "Conditions for automatic discount"
        },
        value: { type: "number" },
        priority: { type: "number", description: "Priority when multiple discounts apply" },
        startsAt: { type: "string" },
        expiresAt: { type: "string" }
      },
      required: ["name", "type", "conditions", "value"]
    }
  },
  {
    name: "calculate_loyalty_points",
    description: "Calculate loyalty points earned for a purchase",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        orderTotal: { type: "number" },
        customerTier: {
          type: "string",
          enum: ["bronze", "silver", "gold", "platinum"]
        }
      },
      required: ["customerId", "orderTotal"]
    }
  },
  {
    name: "redeem_loyalty_points",
    description: "Redeem loyalty points for a discount",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        points: { type: "number" },
        orderId: { type: "string" }
      },
      required: ["customerId", "points"]
    }
  },
  {
    name: "get_promotion_analytics",
    description: "Get analytics for promotions and discount usage",
    inputSchema: {
      type: "object",
      properties: {
        startDate: { type: "string" },
        endDate: { type: "string" },
        code: { type: "string", description: "Specific code to analyze" }
      },
      required: ["startDate", "endDate"]
    }
  }
];

async function createDiscountCode(args) {
  const {
    code,
    type,
    value,
    minimumPurchase = 0,
    maximumDiscount = null,
    usageLimit = null,
    usageLimitPerCustomer = null,
    startsAt = new Date().toISOString(),
    expiresAt = null,
    restrictions = { customerTypes: ['all'], productCategories: [], excludedProducts: [] }
  } = args;

  if (discountCodes.has(code)) {
    throw new Error(`Discount code ${code} already exists`);
  }

  const discount = {
    code,
    type,
    value,
    minimumPurchase,
    maximumDiscount,
    usageLimit,
    usageLimitPerCustomer,
    usageCount: 0,
    // Plain object rather than a Map so the record survives JSON serialization.
    customerUsage: {},
    startsAt,
    expiresAt,
    status: 'active',
    restrictions,
    createdAt: new Date().toISOString()
  };

  discountCodes.set(code, discount);

  return {
    success: true,
    discountCode: discount
  };
}

async function validateDiscountCode(args) {
  const { code, customerId, cartTotal, cartItems = [] } = args;

  const discount = discountCodes.get(code.toUpperCase());

  if (!discount) {
    return {
      valid: false,
      error: 'Invalid discount code'
    };
  }

  // Check status
  if (discount.status !== 'active') {
    return {
      valid: false,
      error: 'This discount code is no longer active'
    };
  }

  // Check dates
  const now = new Date();
  if (new Date(discount.startsAt) > now) {
    return {
      valid: false,
      error: 'This discount code is not yet valid'
    };
  }

  if (discount.expiresAt && new Date(discount.expiresAt) < now) {
    return {
      valid: false,
      error: 'This discount code has expired'
    };
  }

  // Check usage limit
  if (discount.usageLimit && discount.usageCount >= discount.usageLimit) {
    return {
      valid: false,
      error: 'This discount code has reached its usage limit'
    };
  }

  // Check per-customer usage limit
  if (customerId && discount.usageLimitPerCustomer) {
    const customerUses = discount.customerUsage?.[customerId] || 0;
    if (customerUses >= discount.usageLimitPerCustomer) {
      return {
        valid: false,
        error: 'You have reached the usage limit for this code'
      };
    }
  }

  // Check minimum purchase
  if (cartTotal < discount.minimumPurchase) {
    return {
      valid: false,
      error: `Minimum purchase of $${discount.minimumPurchase.toFixed(2)} required`
    };
  }

  // Calculate discount amount
  let discountAmount = 0;
  if (discount.type === 'percentage') {
    discountAmount = cartTotal * (discount.value / 100);
    if (discount.maximumDiscount) {
      discountAmount = Math.min(discountAmount, discount.maximumDiscount);
    }
  } else if (discount.type === 'fixed_amount') {
    discountAmount = discount.value;
  }

  return {
    valid: true,
    discountCode: discount,
    discountAmount: parseFloat(discountAmount.toFixed(2)),
    finalTotal: parseFloat((cartTotal - discountAmount).toFixed(2))
  };
}

async function applyDiscount(args) {
  const { code, orderId, orderTotal, customerId } = args;

  const validation = await validateDiscountCode({
    code,
    customerId,
    cartTotal: orderTotal
  });

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const discount = discountCodes.get(code.toUpperCase());
  discount.usageCount++;
  // Record per-customer usage so usageLimitPerCustomer is enforced on reuse.
  if (customerId) {
    discount.customerUsage = discount.customerUsage || {};
    discount.customerUsage[customerId] = (discount.customerUsage[customerId] || 0) + 1;
  }
  discountCodes.set(code.toUpperCase(), discount);

  return {
    success: true,
    orderId,
    code,
    discountAmount: validation.discountAmount,
    finalTotal: validation.finalTotal
  };
}

async function getDiscountCode(args) {
  const { code } = args;

  const discount = discountCodes.get(code.toUpperCase());
  if (!discount) throw new Error('Discount code not found');

  return discount;
}

async function listDiscountCodes(args) {
  const { status, type, limit = 50, offset = 0 } = args;

  let results = Array.from(discountCodes.values());

  if (status) {
    const now = new Date();
    results = results.filter(d => {
      if (status === 'expired') {
        return d.expiresAt && new Date(d.expiresAt) < now;
      }
      return d.status === status;
    });
  }

  if (type) {
    results = results.filter(d => d.type === type);
  }

  const total = results.length;

  return {
    discountCodes: results.slice(offset, offset + limit),
    total,
    limit,
    offset,
    hasMore: offset + limit < total
  };
}

async function disableDiscountCode(args) {
  const { code } = args;

  const discount = discountCodes.get(code.toUpperCase());
  if (!discount) throw new Error('Discount code not found');

  discount.status = 'disabled';
  discountCodes.set(code.toUpperCase(), discount);

  return {
    success: true,
    message: `Discount code ${code} has been disabled`
  };
}

async function createAutomaticDiscount(args) {
  const { name, type, conditions, value, priority = 0, startsAt, expiresAt } = args;

  const id = `auto_${nextPromoId++}`;

  const promotion = {
    id,
    name,
    type,
    conditions,
    value,
    priority,
    startsAt: startsAt || new Date().toISOString(),
    expiresAt,
    status: 'active',
    createdAt: new Date().toISOString()
  };

  promotions.set(id, promotion);

  return {
    success: true,
    promotion
  };
}

async function calculateLoyaltyPoints(args) {
  const { customerId, orderTotal, customerTier = 'bronze' } = args;

  // Points per dollar by tier
  const tierMultipliers = {
    bronze: 1,
    silver: 1.5,
    gold: 2,
    platinum: 3
  };

  const pointsPerDollar = tierMultipliers[customerTier];
  const pointsEarned = Math.floor(orderTotal * pointsPerDollar);

  return {
    customerId,
    orderTotal,
    customerTier,
    pointsEarned,
    pointsPerDollar
  };
}

async function redeemLoyaltyPoints(args) {
  const { customerId, points, orderId } = args;

  // 100 points = $1 discount
  const discountAmount = points / 100;

  return {
    success: true,
    customerId,
    pointsRedeemed: points,
    discountAmount: parseFloat(discountAmount.toFixed(2)),
    orderId
  };
}

async function getPromotionAnalytics(args) {
  const { startDate, endDate, code } = args;

  let codes = Array.from(discountCodes.values());

  if (code) {
    codes = codes.filter(c => c.code === code.toUpperCase());
  }

  const totalUsage = codes.reduce((sum, c) => sum + c.usageCount, 0);
  const totalDiscountValue = totalUsage * 25; // Estimated

  return {
    period: { startDate, endDate },
    totalCodes: codes.length,
    activeCodes: codes.filter(c => c.status === 'active').length,
    totalUsage,
    estimatedDiscountValue: totalDiscountValue,
    topCodes: codes
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, 10)
      .map(c => ({
        code: c.code,
        type: c.type,
        usageCount: c.usageCount,
        value: c.value
      }))
  };
}

const server = new Server(
  { name: "promotions-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    switch (name) {
      case "create_discount_code": result = await createDiscountCode(args); break;
      case "validate_discount_code": result = await validateDiscountCode(args); break;
      case "apply_discount": result = await applyDiscount(args); break;
      case "get_discount_code": result = await getDiscountCode(args); break;
      case "list_discount_codes": result = await listDiscountCodes(args); break;
      case "disable_discount_code": result = await disableDiscountCode(args); break;
      case "create_automatic_discount": result = await createAutomaticDiscount(args); break;
      case "calculate_loyalty_points": result = await calculateLoyaltyPoints(args); break;
      case "redeem_loyalty_points": result = await redeemLoyaltyPoints(args); break;
      case "get_promotion_analytics": result = await getPromotionAnalytics(args); break;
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
  console.error("Promotions & Discounts MCP Server running");
}

run().catch(console.error);
