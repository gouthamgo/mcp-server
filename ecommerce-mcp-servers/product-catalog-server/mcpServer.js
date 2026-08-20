#!/usr/bin/env node

/**
 * Product Catalog MCP Server
 *
 * Provides comprehensive product management capabilities for ecommerce platforms.
 * Features: CRUD operations, search, filtering, bulk operations, and inventory sync.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

// In-memory product database (replace with real database in production)
const products = new Map();
let nextProductId = 1;

// Sample data
products.set('1', {
  id: '1',
  sku: 'TSHIRT-001',
  name: 'Classic Cotton T-Shirt',
  description: 'Comfortable cotton t-shirt perfect for everyday wear',
  price: 29.99,
  compareAtPrice: 39.99,
  category: 'Apparel',
  tags: ['clothing', 'casual', 'cotton'],
  variants: [
    { id: 'v1', size: 'S', color: 'Blue', stock: 50, sku: 'TSHIRT-001-S-BLUE' },
    { id: 'v2', size: 'M', color: 'Blue', stock: 75, sku: 'TSHIRT-001-M-BLUE' },
    { id: 'v3', size: 'L', color: 'Blue', stock: 60, sku: 'TSHIRT-001-L-BLUE' }
  ],
  images: ['https://example.com/tshirt-blue.jpg'],
  status: 'active',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
});
nextProductId = 2;

// Tool definitions
const tools = [
  {
    name: "search_products",
    description: "Search products by name, SKU, category, or tags. Supports pagination and filtering.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query (searches name, SKU, description)"
        },
        category: {
          type: "string",
          description: "Filter by category"
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Filter by tags"
        },
        status: {
          type: "string",
          enum: ["active", "draft", "archived"],
          description: "Filter by status"
        },
        minPrice: {
          type: "number",
          description: "Minimum price filter"
        },
        maxPrice: {
          type: "number",
          description: "Maximum price filter"
        },
        limit: {
          type: "number",
          description: "Number of results to return (default: 20)"
        },
        offset: {
          type: "number",
          description: "Offset for pagination (default: 0)"
        }
      }
    }
  },
  {
    name: "get_product",
    description: "Get detailed information about a specific product by ID or SKU",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Product ID"
        },
        sku: {
          type: "string",
          description: "Product SKU (alternative to ID)"
        }
      }
    }
  },
  {
    name: "create_product",
    description: "Create a new product in the catalog",
    inputSchema: {
      type: "object",
      properties: {
        sku: {
          type: "string",
          description: "Product SKU (must be unique)"
        },
        name: {
          type: "string",
          description: "Product name"
        },
        description: {
          type: "string",
          description: "Product description"
        },
        price: {
          type: "number",
          description: "Product price"
        },
        compareAtPrice: {
          type: "number",
          description: "Compare at price (for showing discounts)"
        },
        category: {
          type: "string",
          description: "Product category"
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Product tags"
        },
        variants: {
          type: "array",
          items: {
            type: "object",
            properties: {
              size: { type: "string" },
              color: { type: "string" },
              stock: { type: "number" },
              sku: { type: "string" }
            }
          },
          description: "Product variants"
        },
        images: {
          type: "array",
          items: { type: "string" },
          description: "Product image URLs"
        },
        status: {
          type: "string",
          enum: ["active", "draft", "archived"],
          description: "Product status"
        }
      },
      required: ["sku", "name", "price"]
    }
  },
  {
    name: "update_product",
    description: "Update an existing product",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Product ID to update"
        },
        sku: {
          type: "string",
          description: "Updated SKU"
        },
        name: {
          type: "string",
          description: "Updated name"
        },
        description: {
          type: "string",
          description: "Updated description"
        },
        price: {
          type: "number",
          description: "Updated price"
        },
        compareAtPrice: {
          type: "number",
          description: "Updated compare at price"
        },
        category: {
          type: "string",
          description: "Updated category"
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Updated tags"
        },
        status: {
          type: "string",
          enum: ["active", "draft", "archived"],
          description: "Updated status"
        }
      },
      required: ["id"]
    }
  },
  {
    name: "delete_product",
    description: "Delete a product from the catalog",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Product ID to delete"
        }
      },
      required: ["id"]
    }
  },
  {
    name: "bulk_update_prices",
    description: "Update prices for multiple products at once",
    inputSchema: {
      type: "object",
      properties: {
        updates: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              price: { type: "number" },
              compareAtPrice: { type: "number" }
            },
            required: ["id", "price"]
          },
          description: "Array of price updates"
        }
      },
      required: ["updates"]
    }
  },
  {
    name: "get_product_variants",
    description: "Get all variants for a specific product",
    inputSchema: {
      type: "object",
      properties: {
        productId: {
          type: "string",
          description: "Product ID"
        }
      },
      required: ["productId"]
    }
  },
  {
    name: "update_variant_stock",
    description: "Update stock quantity for a product variant",
    inputSchema: {
      type: "object",
      properties: {
        productId: {
          type: "string",
          description: "Product ID"
        },
        variantId: {
          type: "string",
          description: "Variant ID"
        },
        stock: {
          type: "number",
          description: "New stock quantity"
        }
      },
      required: ["productId", "variantId", "stock"]
    }
  }
];

// Tool implementations
async function searchProducts(args) {
  const {
    query = '',
    category,
    tags = [],
    status,
    minPrice,
    maxPrice,
    limit = 20,
    offset = 0
  } = args;

  let results = Array.from(products.values());

  // Filter by query
  if (query) {
    const lowerQuery = query.toLowerCase();
    results = results.filter(p =>
      p.name.toLowerCase().includes(lowerQuery) ||
      p.sku.toLowerCase().includes(lowerQuery) ||
      p.description.toLowerCase().includes(lowerQuery)
    );
  }

  // Filter by category
  if (category) {
    results = results.filter(p => p.category === category);
  }

  // Filter by tags
  if (tags.length > 0) {
    results = results.filter(p =>
      tags.some(tag => p.tags.includes(tag))
    );
  }

  // Filter by status
  if (status) {
    results = results.filter(p => p.status === status);
  }

  // Filter by price range
  if (minPrice !== undefined) {
    results = results.filter(p => p.price >= minPrice);
  }
  if (maxPrice !== undefined) {
    results = results.filter(p => p.price <= maxPrice);
  }

  const total = results.length;
  const paginatedResults = results.slice(offset, offset + limit);

  return {
    products: paginatedResults,
    total,
    limit,
    offset,
    hasMore: offset + limit < total
  };
}

async function getProduct(args) {
  const { id, sku } = args;

  if (!id && !sku) {
    throw new Error('Either id or sku must be provided');
  }

  let product;
  if (id) {
    product = products.get(id);
  } else if (sku) {
    product = Array.from(products.values()).find(p => p.sku === sku);
  }

  if (!product) {
    throw new Error(`Product not found`);
  }

  return product;
}

async function createProduct(args) {
  const {
    sku,
    name,
    description = '',
    price,
    compareAtPrice,
    category = 'Uncategorized',
    tags = [],
    variants = [],
    images = [],
    status = 'draft'
  } = args;

  // Check if SKU already exists
  const existingSku = Array.from(products.values()).find(p => p.sku === sku);
  if (existingSku) {
    throw new Error(`Product with SKU ${sku} already exists`);
  }

  const id = String(nextProductId++);
  const now = new Date().toISOString();

  // Assign an id to any variant supplied without one, otherwise
  // update_variant_stock has no handle to address it by.
  const variantsWithIds = variants.map((variant, index) => ({
    ...variant,
    id: variant.id || `v${index + 1}`
  }));

  const product = {
    id,
    sku,
    name,
    description,
    price,
    compareAtPrice,
    category,
    tags,
    variants: variantsWithIds,
    images,
    status,
    createdAt: now,
    updatedAt: now
  };

  products.set(id, product);

  return {
    success: true,
    product
  };
}

async function updateProduct(args) {
  const { id, ...updates } = args;

  const product = products.get(id);
  if (!product) {
    throw new Error(`Product ${id} not found`);
  }

  // Check if SKU is being changed and if it's unique
  if (updates.sku && updates.sku !== product.sku) {
    const existingSku = Array.from(products.values()).find(p => p.sku === updates.sku);
    if (existingSku) {
      throw new Error(`Product with SKU ${updates.sku} already exists`);
    }
  }

  const updatedProduct = {
    ...product,
    ...updates,
    updatedAt: new Date().toISOString()
  };

  products.set(id, updatedProduct);

  return {
    success: true,
    product: updatedProduct
  };
}

async function deleteProduct(args) {
  const { id } = args;

  if (!products.has(id)) {
    throw new Error(`Product ${id} not found`);
  }

  products.delete(id);

  return {
    success: true,
    message: `Product ${id} deleted successfully`
  };
}

async function bulkUpdatePrices(args) {
  const { updates } = args;
  const results = [];

  for (const update of updates) {
    try {
      const product = products.get(update.id);
      if (!product) {
        results.push({
          id: update.id,
          success: false,
          error: 'Product not found'
        });
        continue;
      }

      product.price = update.price;
      if (update.compareAtPrice !== undefined) {
        product.compareAtPrice = update.compareAtPrice;
      }
      product.updatedAt = new Date().toISOString();

      products.set(update.id, product);

      results.push({
        id: update.id,
        success: true
      });
    } catch (error) {
      results.push({
        id: update.id,
        success: false,
        error: error.message
      });
    }
  }

  const successCount = results.filter(r => r.success).length;

  return {
    totalUpdates: updates.length,
    successful: successCount,
    failed: updates.length - successCount,
    results
  };
}

async function getProductVariants(args) {
  const { productId } = args;

  const product = products.get(productId);
  if (!product) {
    throw new Error(`Product ${productId} not found`);
  }

  return {
    productId,
    productName: product.name,
    variants: product.variants || []
  };
}

async function updateVariantStock(args) {
  const { productId, variantId, stock } = args;

  const product = products.get(productId);
  if (!product) {
    throw new Error(`Product ${productId} not found`);
  }

  const variant = product.variants.find(v => v.id === variantId);
  if (!variant) {
    throw new Error(`Variant ${variantId} not found`);
  }

  variant.stock = stock;
  product.updatedAt = new Date().toISOString();

  products.set(productId, product);

  return {
    success: true,
    variant
  };
}

// Initialize server
const server = new Server(
  {
    name: "product-catalog-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools
}));

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;

    switch (name) {
      case "search_products":
        result = await searchProducts(args);
        break;
      case "get_product":
        result = await getProduct(args);
        break;
      case "create_product":
        result = await createProduct(args);
        break;
      case "update_product":
        result = await updateProduct(args);
        break;
      case "delete_product":
        result = await deleteProduct(args);
        break;
      case "bulk_update_prices":
        result = await bulkUpdatePrices(args);
        break;
      case "get_product_variants":
        result = await getProductVariants(args);
        break;
      case "update_variant_stock":
        result = await updateVariantStock(args);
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

// Start server
async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Product Catalog MCP Server running on STDIO");
}

run().catch(console.error);
