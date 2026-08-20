#!/usr/bin/env node

/**
 * Shipping & Fulfillment MCP Server
 *
 * Shipping rate calculation, label generation, tracking, and carrier integration.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const shipments = new Map();
let nextShipmentId = 1;

const carrierRates = {
  'usps': { base: 5.99, perLb: 1.50, name: 'USPS Priority Mail' },
  'ups': { base: 8.99, perLb: 2.00, name: 'UPS Ground' },
  'fedex': { base: 9.99, perLb: 2.25, name: 'FedEx Ground' },
  'dhl': { base: 12.99, perLb: 2.50, name: 'DHL Express' }
};

const tools = [
  {
    name: "calculate_shipping_rates",
    description: "Calculate shipping rates from multiple carriers",
    inputSchema: {
      type: "object",
      properties: {
        from: {
          type: "object",
          properties: {
            zip: { type: "string" },
            country: { type: "string" }
          },
          required: ["zip", "country"]
        },
        to: {
          type: "object",
          properties: {
            zip: { type: "string" },
            country: { type: "string" }
          },
          required: ["zip", "country"]
        },
        package: {
          type: "object",
          properties: {
            weight: { type: "number", description: "Weight in pounds" },
            length: { type: "number" },
            width: { type: "number" },
            height: { type: "number" }
          },
          required: ["weight"]
        },
        carriers: {
          type: "array",
          items: { type: "string", enum: ["usps", "ups", "fedex", "dhl"] },
          description: "Carriers to quote (omit for all)"
        }
      },
      required: ["from", "to", "package"]
    }
  },
  {
    name: "create_shipment",
    description: "Create a shipment and generate shipping label",
    inputSchema: {
      type: "object",
      properties: {
        orderId: { type: "string" },
        carrier: { type: "string", enum: ["usps", "ups", "fedex", "dhl"] },
        service: { type: "string" },
        from: {
          type: "object",
          properties: {
            name: { type: "string" },
            address1: { type: "string" },
            city: { type: "string" },
            state: { type: "string" },
            zip: { type: "string" },
            country: { type: "string" }
          },
          required: ["name", "address1", "city", "state", "zip", "country"]
        },
        to: { type: "object" },
        package: { type: "object" }
      },
      required: ["orderId", "carrier", "from", "to", "package"]
    }
  },
  {
    name: "get_shipment",
    description: "Get shipment details and status",
    inputSchema: {
      type: "object",
      properties: {
        shipmentId: { type: "string" }
      },
      required: ["shipmentId"]
    }
  },
  {
    name: "track_shipment",
    description: "Track a shipment by tracking number",
    inputSchema: {
      type: "object",
      properties: {
        trackingNumber: { type: "string" },
        carrier: { type: "string" }
      },
      required: ["trackingNumber"]
    }
  },
  {
    name: "cancel_shipment",
    description: "Cancel a shipment and void the label",
    inputSchema: {
      type: "object",
      properties: {
        shipmentId: { type: "string" }
      },
      required: ["shipmentId"]
    }
  },
  {
    name: "update_shipment_status",
    description: "Update shipment status (for internal tracking)",
    inputSchema: {
      type: "object",
      properties: {
        shipmentId: { type: "string" },
        status: {
          type: "string",
          enum: ["pending", "picked_up", "in_transit", "out_for_delivery", "delivered", "exception", "returned"]
        },
        location: { type: "string" },
        note: { type: "string" }
      },
      required: ["shipmentId", "status"]
    }
  },
  {
    name: "estimate_delivery_date",
    description: "Estimate delivery date for a shipment",
    inputSchema: {
      type: "object",
      properties: {
        carrier: { type: "string" },
        service: { type: "string" },
        fromZip: { type: "string" },
        toZip: { type: "string" },
        shipDate: { type: "string", description: "ISO date string" }
      },
      required: ["carrier", "fromZip", "toZip"]
    }
  },
  {
    name: "validate_address",
    description: "Validate and standardize a shipping address",
    inputSchema: {
      type: "object",
      properties: {
        address1: { type: "string" },
        address2: { type: "string" },
        city: { type: "string" },
        state: { type: "string" },
        zip: { type: "string" },
        country: { type: "string" }
      },
      required: ["address1", "city", "state", "zip", "country"]
    }
  }
];

async function calculateShippingRates(args) {
  const { from, to, package: pkg, carriers } = args;

  const requestedCarriers = carriers || Object.keys(carrierRates);
  const rates = [];

  for (const carrier of requestedCarriers) {
    if (!carrierRates[carrier]) continue;

    const rate = carrierRates[carrier];
    const cost = rate.base + (pkg.weight * rate.perLb);

    // Add distance-based multiplier
    const distanceMultiplier = from.country !== to.country ? 2.5 : 1.0;
    const finalCost = cost * distanceMultiplier;

    rates.push({
      carrier,
      service: rate.name,
      cost: parseFloat(finalCost.toFixed(2)),
      estimatedDays: carrier === 'dhl' ? 2 : carrier === 'fedex' ? 3 : carrier === 'ups' ? 4 : 5,
      currency: 'USD'
    });
  }

  return {
    rates: rates.sort((a, b) => a.cost - b.cost),
    from,
    to,
    package: pkg
  };
}

async function createShipment(args) {
  const { orderId, carrier, service, from, to, package: pkg } = args;

  const id = `ship_${nextShipmentId++}`;
  const trackingNumber = `1Z${carrier.toUpperCase()}${Math.random().toString(36).substr(2, 12).toUpperCase()}`;
  const now = new Date().toISOString();

  const shipment = {
    id,
    orderId,
    carrier,
    service: service || carrierRates[carrier].name,
    trackingNumber,
    from,
    to,
    package: pkg,
    status: 'pending',
    labelUrl: `https://example.com/labels/${id}.pdf`,
    cost: carrierRates[carrier].base + (pkg.weight * carrierRates[carrier].perLb),
    events: [{
      status: 'pending',
      location: `${from.city}, ${from.state}`,
      timestamp: now,
      description: 'Shipment created'
    }],
    createdAt: now,
    updatedAt: now
  };

  shipments.set(id, shipment);

  return {
    success: true,
    shipment
  };
}

async function getShipment(args) {
  const { shipmentId } = args;

  const shipment = shipments.get(shipmentId);
  if (!shipment) throw new Error('Shipment not found');

  return shipment;
}

async function trackShipment(args) {
  const { trackingNumber, carrier } = args;

  const shipment = Array.from(shipments.values())
    .find(s => s.trackingNumber === trackingNumber);

  if (!shipment) {
    throw new Error('Tracking number not found');
  }

  return {
    trackingNumber,
    carrier: shipment.carrier,
    status: shipment.status,
    events: shipment.events,
    estimatedDelivery: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
  };
}

async function cancelShipment(args) {
  const { shipmentId } = args;

  const shipment = shipments.get(shipmentId);
  if (!shipment) throw new Error('Shipment not found');

  if (shipment.status !== 'pending') {
    throw new Error('Can only cancel pending shipments');
  }

  shipment.status = 'cancelled';
  shipment.updatedAt = new Date().toISOString();
  shipments.set(shipmentId, shipment);

  return {
    success: true,
    message: 'Shipment cancelled and label voided'
  };
}

async function updateShipmentStatus(args) {
  const { shipmentId, status, location, note } = args;

  const shipment = shipments.get(shipmentId);
  if (!shipment) throw new Error('Shipment not found');

  const now = new Date().toISOString();

  shipment.status = status;
  shipment.updatedAt = now;

  shipment.events.push({
    status,
    location: location || shipment.to.city,
    timestamp: now,
    description: note || `Status updated to ${status}`
  });

  shipments.set(shipmentId, shipment);

  return {
    success: true,
    shipment
  };
}

async function estimateDeliveryDate(args) {
  const { carrier, fromZip, toZip, shipDate } = args;

  const baseDate = shipDate ? new Date(shipDate) : new Date();
  if (Number.isNaN(baseDate.getTime())) {
    throw new Error(`Invalid shipDate: ${shipDate}. Expected an ISO date string.`);
  }

  const transitDays = carrierRates[carrier] ?
    (carrier === 'dhl' ? 2 : carrier === 'fedex' ? 3 : carrier === 'ups' ? 4 : 5) : 5;

  // Add days (skip weekends for simplicity)
  let estimatedDate = new Date(baseDate);
  let daysAdded = 0;

  while (daysAdded < transitDays) {
    estimatedDate.setDate(estimatedDate.getDate() + 1);
    const dayOfWeek = estimatedDate.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not Sunday (0) or Saturday (6)
      daysAdded++;
    }
  }

  return {
    carrier,
    transitDays,
    shipDate: baseDate.toISOString(),
    estimatedDeliveryDate: estimatedDate.toISOString(),
    estimatedDeliveryDateFormatted: estimatedDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  };
}

async function validateAddress(args) {
  const { address1, address2, city, state, zip, country } = args;

  // Simple validation (in production, use real address validation service)
  const isValid = address1 && city && state && zip && country;

  if (!isValid) {
    return {
      valid: false,
      errors: ['Incomplete address information']
    };
  }

  // Return standardized address
  return {
    valid: true,
    standardizedAddress: {
      address1: address1.toUpperCase(),
      address2: address2 ? address2.toUpperCase() : '',
      city: city.toUpperCase(),
      state: state.toUpperCase(),
      zip: zip,
      country: country.toUpperCase()
    },
    suggestions: []
  };
}

const server = new Server(
  { name: "shipping-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    switch (name) {
      case "calculate_shipping_rates": result = await calculateShippingRates(args); break;
      case "create_shipment": result = await createShipment(args); break;
      case "get_shipment": result = await getShipment(args); break;
      case "track_shipment": result = await trackShipment(args); break;
      case "cancel_shipment": result = await cancelShipment(args); break;
      case "update_shipment_status": result = await updateShipmentStatus(args); break;
      case "estimate_delivery_date": result = await estimateDeliveryDate(args); break;
      case "validate_address": result = await validateAddress(args); break;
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
  console.error("Shipping & Fulfillment MCP Server running");
}

run().catch(console.error);
