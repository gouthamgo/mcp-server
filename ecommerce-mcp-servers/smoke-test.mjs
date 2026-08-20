#!/usr/bin/env node

/**
 * Smoke test for the ecommerce MCP servers.
 *
 * For each server: spawns it over stdio, performs the MCP initialize
 * handshake, lists its tools, and runs a small set of happy-path tool calls
 * against the seeded demo data.
 *
 * Run from this directory after installing dependencies:
 *   node smoke-test.mjs
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CALL_TIMEOUT_MS = 5000;

const ADDRESS = {
  name: 'John Doe',
  address1: '123 Main St',
  city: 'New York',
  state: 'NY',
  zip: '10001',
  country: 'US'
};

// Each server declares its expected tool count and a few happy-path calls.
const SERVERS = [
  {
    dir: 'product-catalog-server',
    expectedTools: 8,
    calls: [
      ['search_products', { query: 't-shirt' }],
      ['get_product', { id: '1' }],
      ['get_product_variants', { productId: '1' }],
      ['update_variant_stock', { productId: '1', variantId: 'v1', stock: 42 }],
      ['create_product', { sku: 'SMOKE-1', name: 'Smoke Product', price: 10, variants: [{ size: 'M', stock: 3 }] }]
    ]
  },
  {
    dir: 'order-processing-server',
    expectedTools: 10,
    calls: [
      ['get_order', { orderId: '1001' }],
      ['search_orders', { status: 'pending' }],
      ['add_order_note', { orderId: '1001', note: 'smoke test' }],
      ['fulfill_order', { orderId: '1001', trackingNumber: 'TRACK1', carrier: 'usps' }],
      ['calculate_order_metrics', { startDate: '2020-01-01', endDate: '2099-01-01' }]
    ]
  },
  {
    dir: 'customer-management-server',
    expectedTools: 9,
    calls: [
      ['get_customer', { customerId: 'CUST-1000' }],
      ['search_customers', { query: 'john' }],
      ['update_loyalty_points', { customerId: 'CUST-1000', points: 50, reason: 'smoke test' }],
      ['add_customer_address', { customerId: 'CUST-1000', address: ADDRESS }],
      ['segment_customers', { criteria: { minOrderCount: 1 } }]
    ]
  },
  {
    dir: 'payment-processing-server',
    expectedTools: 9,
    calls: [
      ['create_payment_intent', { amount: 7537, currency: 'USD', customerId: 'CUST-1000' }],
      ['capture_payment', { paymentIntentId: 'pi_1' }],
      ['refund_payment', { paymentIntentId: 'pi_1', amount: 1000, reason: 'requested_by_customer' }],
      ['calculate_fees', { amount: 10000, currency: 'USD', paymentType: 'card' }]
    ]
  },
  {
    dir: 'shipping-server',
    expectedTools: 8,
    calls: [
      ['calculate_shipping_rates', { from: ADDRESS, to: ADDRESS, package: { weight: 2 } }],
      ['create_shipment', { orderId: '1001', carrier: 'usps', from: ADDRESS, to: ADDRESS, package: { weight: 2 } }],
      ['estimate_delivery_date', { carrier: 'usps', fromZip: '10001', toZip: '94105' }],
      ['estimate_delivery_date', { carrier: 'usps', fromZip: '10001', toZip: '94105', shipDate: '2026-01-05T00:00:00Z' }],
      ['validate_address', ADDRESS]
    ]
  },
  {
    dir: 'analytics-server',
    expectedTools: 8,
    calls: [
      ['get_sales_report', { startDate: '2020-01-01', endDate: '2099-01-01' }],
      ['get_conversion_funnel', { startDate: '2020-01-01', endDate: '2099-01-01' }],
      ['get_revenue_forecast', { periods: 3 }],
      ['get_top_products', { metric: 'revenue', startDate: '2020-01-01', endDate: '2099-01-01' }]
    ]
  },
  {
    dir: 'reviews-server',
    expectedTools: 9,
    calls: [
      ['get_product_reviews', { productId: '1' }],
      ['submit_review', { productId: '1', customerId: 'CUST-1000', rating: 4, content: 'smoke test' }],
      ['moderate_review', { reviewId: '2', action: 'approve' }],
      ['get_review_statistics', { productId: '1' }],
      ['analyze_sentiment', { productId: '1' }]
    ]
  },
  {
    dir: 'promotions-server',
    expectedTools: 10,
    calls: [
      ['validate_discount_code', { code: 'SAVE20', cartTotal: 100 }],
      ['apply_discount', { code: 'SAVE20', orderId: '1001', orderTotal: 100, customerId: 'CUST-1000' }],
      ['create_discount_code', { code: 'SMOKE10', type: 'fixed_amount', value: 10 }],
      ['calculate_loyalty_points', { customerId: 'CUST-1000', orderTotal: 100, customerTier: 'gold' }],
      ['get_promotion_analytics', { startDate: '2020-01-01', endDate: '2099-01-01' }]
    ]
  }
];

function connect(dir) {
  const proc = spawn('node', [path.join(ROOT, dir, 'mcpServer.js')], {
    stdio: ['pipe', 'pipe', 'pipe']
  });

  const pending = new Map();
  let buffer = '';
  let nextId = 1;

  proc.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let newline;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      try {
        const message = JSON.parse(line);
        const resolve = pending.get(message.id);
        if (resolve) {
          pending.delete(message.id);
          resolve(message);
        }
      } catch {
        // Non-JSON output on stdout is ignored.
      }
    }
  });

  const send = (method, params) => new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    setTimeout(() => {
      if (pending.delete(id)) resolve({ error: { message: `timed out after ${CALL_TIMEOUT_MS}ms` } });
    }, CALL_TIMEOUT_MS);
  });

  const notify = (method) => {
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
  };

  return { proc, send, notify };
}

async function testServer(server) {
  const { proc, send, notify } = connect(server.dir);
  const failures = [];
  let toolCount = 0;

  try {
    const init = await send('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'smoke-test', version: '1.0.0' }
    });
    if (init.error) {
      failures.push(`initialize: ${init.error.message}`);
      return { ...server, toolCount, failures };
    }
    notify('notifications/initialized');

    const listed = await send('tools/list', {});
    const tools = listed?.result?.tools ?? [];
    toolCount = tools.length;

    if (toolCount !== server.expectedTools) {
      failures.push(`expected ${server.expectedTools} tools, found ${toolCount}`);
    }

    const names = new Set(tools.map((tool) => tool.name));
    for (const [name, args] of server.calls) {
      if (!names.has(name)) {
        failures.push(`${name}: not advertised by tools/list`);
        continue;
      }
      const response = await send('tools/call', { name, arguments: args });
      if (response.error) failures.push(`${name}: ${response.error.message}`);
      else if (response.result?.isError) failures.push(`${name}: ${response.result.content?.[0]?.text}`);
    }
  } finally {
    proc.kill();
  }

  return { ...server, toolCount, failures };
}

const results = [];
for (const server of SERVERS) {
  results.push(await testServer(server));
}

let totalTools = 0;
let totalFailures = 0;

for (const result of results) {
  totalTools += result.toolCount;
  totalFailures += result.failures.length;
  const status = result.failures.length === 0 ? 'PASS' : 'FAIL';
  console.log(`${status}  ${result.dir} (${result.toolCount} tools)`);
  for (const failure of result.failures) {
    console.log(`        ${failure}`);
  }
}

console.log(`\n${results.length} servers, ${totalTools} tools, ${totalFailures} failures`);
process.exit(totalFailures === 0 ? 0 : 1);
