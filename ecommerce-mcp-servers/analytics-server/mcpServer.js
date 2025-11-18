#!/usr/bin/env node

/**
 * Analytics MCP Server
 *
 * Sales analytics, reporting, and business intelligence for ecommerce platforms.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

// Sample analytics data
const sampleData = {
  sales: [
    { date: '2025-01-01', revenue: 1250.00, orders: 15, customers: 12 },
    { date: '2025-01-02', revenue: 980.50, orders: 12, customers: 10 },
    { date: '2025-01-03', revenue: 1580.75, orders: 20, customers: 18 }
  ],
  products: [
    { id: '1', name: 'T-Shirt', views: 450, conversions: 23, revenue: 689.77 },
    { id: '2', name: 'Hoodie', views: 320, conversions: 15, revenue: 899.85 }
  ]
};

const tools = [
  {
    name: "get_sales_report",
    description: "Generate sales report for a date range",
    inputSchema: {
      type: "object",
      properties: {
        startDate: { type: "string", description: "Start date (ISO format)" },
        endDate: { type: "string", description: "End date (ISO format)" },
        groupBy: {
          type: "string",
          enum: ["day", "week", "month"],
          description: "Group results by time period"
        }
      },
      required: ["startDate", "endDate"]
    }
  },
  {
    name: "get_product_performance",
    description: "Analyze product performance metrics",
    inputSchema: {
      type: "object",
      properties: {
        productIds: {
          type: "array",
          items: { type: "string" },
          description: "Specific product IDs (omit for all)"
        },
        startDate: { type: "string" },
        endDate: { type: "string" },
        metrics: {
          type: "array",
          items: {
            type: "string",
            enum: ["views", "conversions", "revenue", "cart_adds", "abandonment_rate"]
          },
          description: "Metrics to include"
        }
      },
      required: ["startDate", "endDate"]
    }
  },
  {
    name: "get_customer_analytics",
    description: "Customer behavior and segmentation analytics",
    inputSchema: {
      type: "object",
      properties: {
        startDate: { type: "string" },
        endDate: { type: "string" },
        segmentBy: {
          type: "string",
          enum: ["tier", "lifetime_value", "order_count", "location"],
          description: "How to segment customers"
        }
      },
      required: ["startDate", "endDate"]
    }
  },
  {
    name: "get_conversion_funnel",
    description: "Analyze conversion funnel metrics",
    inputSchema: {
      type: "object",
      properties: {
        startDate: { type: "string" },
        endDate: { type: "string" }
      },
      required: ["startDate", "endDate"]
    }
  },
  {
    name: "get_revenue_forecast",
    description: "Forecast revenue based on historical data",
    inputSchema: {
      type: "object",
      properties: {
        periods: {
          type: "number",
          description: "Number of periods to forecast (days/weeks/months)"
        },
        period: {
          type: "string",
          enum: ["day", "week", "month"],
          description: "Forecast period unit"
        }
      },
      required: ["periods"]
    }
  },
  {
    name: "get_top_products",
    description: "Get top performing products by various metrics",
    inputSchema: {
      type: "object",
      properties: {
        metric: {
          type: "string",
          enum: ["revenue", "units_sold", "views", "conversions"],
          description: "Metric to rank by"
        },
        startDate: { type: "string" },
        endDate: { type: "string" },
        limit: {
          type: "number",
          description: "Number of products to return (default: 10)"
        }
      },
      required: ["metric", "startDate", "endDate"]
    }
  },
  {
    name: "get_cart_abandonment",
    description: "Analyze cart abandonment rates and reasons",
    inputSchema: {
      type: "object",
      properties: {
        startDate: { type: "string" },
        endDate: { type: "string" }
      },
      required: ["startDate", "endDate"]
    }
  },
  {
    name: "get_cohort_analysis",
    description: "Analyze customer cohorts and retention",
    inputSchema: {
      type: "object",
      properties: {
        cohortBy: {
          type: "string",
          enum: ["month", "quarter"],
          description: "How to group cohorts"
        },
        periods: {
          type: "number",
          description: "Number of periods to analyze"
        }
      },
      required: ["cohortBy", "periods"]
    }
  }
];

async function getSalesReport(args) {
  const { startDate, endDate, groupBy = 'day' } = args;

  // In production, query from database
  const data = sampleData.sales;

  const totalRevenue = data.reduce((sum, d) => sum + d.revenue, 0);
  const totalOrders = data.reduce((sum, d) => sum + d.orders, 0);
  const uniqueCustomers = data.reduce((sum, d) => sum + d.customers, 0);

  return {
    period: { startDate, endDate },
    summary: {
      totalRevenue: parseFloat(totalRevenue.toFixed(2)),
      totalOrders,
      uniqueCustomers,
      averageOrderValue: parseFloat((totalRevenue / totalOrders).toFixed(2)),
      revenuePerCustomer: parseFloat((totalRevenue / uniqueCustomers).toFixed(2))
    },
    dailyData: data,
    groupBy
  };
}

async function getProductPerformance(args) {
  const { productIds, startDate, endDate, metrics = ['views', 'conversions', 'revenue'] } = args;

  let data = sampleData.products;

  if (productIds && productIds.length > 0) {
    data = data.filter(p => productIds.includes(p.id));
  }

  const performance = data.map(p => {
    const result = { id: p.id, name: p.name };

    if (metrics.includes('views')) result.views = p.views;
    if (metrics.includes('conversions')) result.conversions = p.conversions;
    if (metrics.includes('revenue')) result.revenue = p.revenue;
    if (metrics.includes('conversion_rate')) {
      result.conversionRate = parseFloat(((p.conversions / p.views) * 100).toFixed(2));
    }

    return result;
  });

  return {
    period: { startDate, endDate },
    products: performance,
    totalProducts: performance.length
  };
}

async function getCustomerAnalytics(args) {
  const { startDate, endDate, segmentBy = 'tier' } = args;

  const segments = {
    platinum: { count: 125, avgLifetimeValue: 2500, avgOrderCount: 25 },
    gold: { count: 450, avgLifetimeValue: 1200, avgOrderCount: 12 },
    silver: { count: 1200, avgLifetimeValue: 500, avgOrderCount: 5 },
    bronze: { count: 3500, avgLifetimeValue: 150, avgOrderCount: 2 }
  };

  return {
    period: { startDate, endDate },
    segmentBy,
    segments,
    totalCustomers: Object.values(segments).reduce((sum, s) => sum + s.count, 0)
  };
}

async function getConversionFunnel(args) {
  const { startDate, endDate } = args;

  return {
    period: { startDate, endDate },
    funnel: [
      { stage: 'Visits', count: 10000, percentage: 100, dropoff: 0 },
      { stage: 'Product Views', count: 5000, percentage: 50, dropoff: 50 },
      { stage: 'Add to Cart', count: 1500, percentage: 15, dropoff: 70 },
      { stage: 'Checkout Started', count: 800, percentage: 8, dropoff: 46.67 },
      { stage: 'Purchase Completed', count: 500, percentage: 5, dropoff: 37.5 }
    ],
    overallConversionRate: 5.0
  };
}

async function getRevenueForecast(args) {
  const { periods, period = 'day' } = args;

  // Simple linear regression forecast
  const historicalRevenue = sampleData.sales.map(d => d.revenue);
  const avgRevenue = historicalRevenue.reduce((a, b) => a + b, 0) / historicalRevenue.length;
  const growthRate = 1.05; // 5% growth

  const forecast = [];
  for (let i = 1; i <= periods; i++) {
    forecast.push({
      period: i,
      forecastRevenue: parseFloat((avgRevenue * Math.pow(growthRate, i)).toFixed(2)),
      confidence: Math.max(60, 95 - (i * 2)) // Confidence decreases over time
    });
  }

  return {
    period,
    periods,
    forecast,
    totalForecastRevenue: forecast.reduce((sum, f) => sum + f.forecastRevenue, 0),
    assumedGrowthRate: '5%'
  };
}

async function getTopProducts(args) {
  const { metric, startDate, endDate, limit = 10 } = args;

  let products = [...sampleData.products];

  // Sort by metric
  products.sort((a, b) => {
    if (metric === 'revenue') return b.revenue - a.revenue;
    if (metric === 'views') return b.views - a.views;
    if (metric === 'conversions') return b.conversions - a.conversions;
    return 0;
  });

  return {
    period: { startDate, endDate },
    metric,
    topProducts: products.slice(0, limit)
  };
}

async function getCartAbandonment(args) {
  const { startDate, endDate } = args;

  return {
    period: { startDate, endDate },
    cartsCreated: 1500,
    cartsAbandoned: 700,
    abandonmentRate: 46.67,
    recoverableValue: 35000.00,
    topReasons: [
      { reason: 'High shipping cost', percentage: 35 },
      { reason: 'Just browsing', percentage: 28 },
      { reason: 'Found better price', percentage: 18 },
      { reason: 'Complicated checkout', percentage: 12 },
      { reason: 'Payment issues', percentage: 7 }
    ]
  };
}

async function getCohortAnalysis(args) {
  const { cohortBy, periods } = args;

  const cohorts = [
    {
      cohort: '2024-Q4',
      initialCustomers: 500,
      retention: [100, 45, 32, 28, 25]
    },
    {
      cohort: '2025-Q1',
      initialCustomers: 650,
      retention: [100, 52, 38, 30]
    }
  ];

  return {
    cohortBy,
    periods,
    cohorts,
    averageRetention: {
      period1: 100,
      period2: 48.5,
      period3: 35,
      period4: 29,
      period5: 25
    }
  };
}

const server = new Server(
  { name: "analytics-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    switch (name) {
      case "get_sales_report": result = await getSalesReport(args); break;
      case "get_product_performance": result = await getProductPerformance(args); break;
      case "get_customer_analytics": result = await getCustomerAnalytics(args); break;
      case "get_conversion_funnel": result = await getConversionFunnel(args); break;
      case "get_revenue_forecast": result = await getRevenueForecast(args); break;
      case "get_top_products": result = await getTopProducts(args); break;
      case "get_cart_abandonment": result = await getCartAbandonment(args); break;
      case "get_cohort_analysis": result = await getCohortAnalysis(args); break;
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
  console.error("Analytics MCP Server running");
}

run().catch(console.error);
