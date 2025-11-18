#!/usr/bin/env node

/**
 * Payment Processing MCP Server
 *
 * Payment processing with Stripe integration, refunds, and payment method management.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const payments = new Map();
const paymentMethods = new Map();
let nextPaymentId = 1;

const tools = [
  {
    name: "create_payment_intent",
    description: "Create a payment intent for processing a payment (Stripe-compatible)",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", description: "Amount in cents" },
        currency: { type: "string", description: "Currency code (USD, EUR, etc.)" },
        customerId: { type: "string" },
        orderId: { type: "string" },
        paymentMethodId: { type: "string" },
        description: { type: "string" },
        metadata: { type: "object" }
      },
      required: ["amount", "currency"]
    }
  },
  {
    name: "capture_payment",
    description: "Capture a previously authorized payment",
    inputSchema: {
      type: "object",
      properties: {
        paymentIntentId: { type: "string" },
        amount: { type: "number", description: "Amount to capture (optional partial)" }
      },
      required: ["paymentIntentId"]
    }
  },
  {
    name: "refund_payment",
    description: "Refund a captured payment (full or partial)",
    inputSchema: {
      type: "object",
      properties: {
        paymentIntentId: { type: "string" },
        amount: { type: "number", description: "Amount to refund (omit for full refund)" },
        reason: { type: "string", enum: ["duplicate", "fraudulent", "requested_by_customer"] }
      },
      required: ["paymentIntentId"]
    }
  },
  {
    name: "get_payment",
    description: "Get payment details and status",
    inputSchema: {
      type: "object",
      properties: {
        paymentIntentId: { type: "string" }
      },
      required: ["paymentIntentId"]
    }
  },
  {
    name: "list_payments",
    description: "List payments with filtering options",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        status: { type: "string", enum: ["requires_payment_method", "requires_confirmation", "requires_action", "processing", "succeeded", "canceled"] },
        startDate: { type: "string" },
        endDate: { type: "string" },
        limit: { type: "number" }
      }
    }
  },
  {
    name: "add_payment_method",
    description: "Add a payment method for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        type: { type: "string", enum: ["card", "bank_account", "paypal"] },
        cardDetails: {
          type: "object",
          properties: {
            number: { type: "string" },
            expMonth: { type: "number" },
            expYear: { type: "number" },
            cvc: { type: "string" }
          }
        },
        isDefault: { type: "boolean" }
      },
      required: ["customerId", "type"]
    }
  },
  {
    name: "list_payment_methods",
    description: "List payment methods for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" }
      },
      required: ["customerId"]
    }
  },
  {
    name: "delete_payment_method",
    description: "Delete a payment method",
    inputSchema: {
      type: "object",
      properties: {
        paymentMethodId: { type: "string" }
      },
      required: ["paymentMethodId"]
    }
  },
  {
    name: "calculate_fees",
    description: "Calculate processing fees for an amount",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", description: "Amount in cents" },
        currency: { type: "string" },
        paymentType: { type: "string", enum: ["card", "bank_account", "paypal"] }
      },
      required: ["amount", "currency", "paymentType"]
    }
  }
];

async function createPaymentIntent(args) {
  const {
    amount,
    currency,
    customerId,
    orderId,
    paymentMethodId,
    description,
    metadata = {}
  } = args;

  const id = `pi_${nextPaymentId++}`;
  const now = new Date().toISOString();

  const payment = {
    id,
    amount,
    currency,
    status: paymentMethodId ? 'requires_confirmation' : 'requires_payment_method',
    customerId,
    orderId,
    paymentMethodId,
    description,
    metadata,
    capturedAmount: 0,
    refundedAmount: 0,
    createdAt: now,
    updatedAt: now
  };

  payments.set(id, payment);

  return {
    success: true,
    paymentIntent: payment,
    clientSecret: `${id}_secret_${Math.random().toString(36).substr(2, 9)}`
  };
}

async function capturePayment(args) {
  const { paymentIntentId, amount } = args;

  const payment = payments.get(paymentIntentId);
  if (!payment) throw new Error('Payment intent not found');

  if (payment.status === 'succeeded') {
    throw new Error('Payment already captured');
  }

  const captureAmount = amount || payment.amount;
  if (captureAmount > payment.amount) {
    throw new Error('Capture amount exceeds payment amount');
  }

  payment.status = 'succeeded';
  payment.capturedAmount = captureAmount;
  payment.updatedAt = new Date().toISOString();

  payments.set(paymentIntentId, payment);

  return {
    success: true,
    payment
  };
}

async function refundPayment(args) {
  const { paymentIntentId, amount, reason = 'requested_by_customer' } = args;

  const payment = payments.get(paymentIntentId);
  if (!payment) throw new Error('Payment intent not found');

  if (payment.status !== 'succeeded') {
    throw new Error('Can only refund succeeded payments');
  }

  const refundAmount = amount || payment.capturedAmount;
  const availableToRefund = payment.capturedAmount - payment.refundedAmount;

  if (refundAmount > availableToRefund) {
    throw new Error(`Refund amount ${refundAmount} exceeds available amount ${availableToRefund}`);
  }

  const refundId = `re_${Date.now()}`;
  payment.refundedAmount += refundAmount;
  payment.updatedAt = new Date().toISOString();

  if (payment.refundedAmount === payment.capturedAmount) {
    payment.status = 'refunded';
  }

  payments.set(paymentIntentId, payment);

  return {
    success: true,
    refund: {
      id: refundId,
      paymentIntentId,
      amount: refundAmount,
      reason,
      status: 'succeeded',
      createdAt: new Date().toISOString()
    },
    payment
  };
}

async function getPayment(args) {
  const { paymentIntentId } = args;

  const payment = payments.get(paymentIntentId);
  if (!payment) throw new Error('Payment intent not found');

  return payment;
}

async function listPayments(args) {
  const { customerId, status, startDate, endDate, limit = 20 } = args;

  let results = Array.from(payments.values());

  if (customerId) {
    results = results.filter(p => p.customerId === customerId);
  }

  if (status) {
    results = results.filter(p => p.status === status);
  }

  if (startDate) {
    results = results.filter(p => p.createdAt >= startDate);
  }

  if (endDate) {
    results = results.filter(p => p.createdAt <= endDate);
  }

  return {
    payments: results.slice(0, limit),
    total: results.length,
    hasMore: results.length > limit
  };
}

async function addPaymentMethod(args) {
  const { customerId, type, cardDetails, isDefault = false } = args;

  const id = `pm_${Date.now()}`;

  const paymentMethod = {
    id,
    customerId,
    type,
    isDefault,
    createdAt: new Date().toISOString()
  };

  if (type === 'card' && cardDetails) {
    // Tokenize card (in real implementation)
    paymentMethod.card = {
      last4: cardDetails.number.slice(-4),
      brand: 'visa', // Detect from number
      expMonth: cardDetails.expMonth,
      expYear: cardDetails.expYear
    };
  }

  if (isDefault) {
    // Unset other default payment methods for this customer
    for (const [id, pm] of paymentMethods.entries()) {
      if (pm.customerId === customerId && pm.isDefault) {
        pm.isDefault = false;
        paymentMethods.set(id, pm);
      }
    }
  }

  paymentMethods.set(id, paymentMethod);

  return {
    success: true,
    paymentMethod
  };
}

async function listPaymentMethods(args) {
  const { customerId } = args;

  const methods = Array.from(paymentMethods.values())
    .filter(pm => pm.customerId === customerId);

  return {
    paymentMethods: methods,
    total: methods.length
  };
}

async function deletePaymentMethod(args) {
  const { paymentMethodId } = args;

  if (!paymentMethods.has(paymentMethodId)) {
    throw new Error('Payment method not found');
  }

  paymentMethods.delete(paymentMethodId);

  return {
    success: true,
    message: 'Payment method deleted'
  };
}

async function calculateFees(args) {
  const { amount, currency, paymentType } = args;

  // Stripe-like fee structure
  const feeStructures = {
    card: { percentage: 0.029, fixed: 30 }, // 2.9% + $0.30
    bank_account: { percentage: 0.008, fixed: 0 }, // 0.8% (ACH)
    paypal: { percentage: 0.034, fixed: 0 } // 3.4%
  };

  const structure = feeStructures[paymentType];
  const percentageFee = Math.round(amount * structure.percentage);
  const totalFee = percentageFee + structure.fixed;

  return {
    amount,
    currency,
    paymentType,
    fee: totalFee,
    feeBreakdown: {
      percentage: percentageFee,
      fixed: structure.fixed
    },
    netAmount: amount - totalFee
  };
}

const server = new Server(
  { name: "payment-processing-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    switch (name) {
      case "create_payment_intent": result = await createPaymentIntent(args); break;
      case "capture_payment": result = await capturePayment(args); break;
      case "refund_payment": result = await refundPayment(args); break;
      case "get_payment": result = await getPayment(args); break;
      case "list_payments": result = await listPayments(args); break;
      case "add_payment_method": result = await addPaymentMethod(args); break;
      case "list_payment_methods": result = await listPaymentMethods(args); break;
      case "delete_payment_method": result = await deletePaymentMethod(args); break;
      case "calculate_fees": result = await calculateFees(args); break;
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
  console.error("Payment Processing MCP Server running");
}

run().catch(console.error);
