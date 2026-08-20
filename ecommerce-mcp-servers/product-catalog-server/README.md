# Product Catalog MCP Server

Product management with CRUD operations, search, filtering, and bulk operations. **8 tools.**

> Reference implementation: products live in an in-memory `Map` and are lost on
> restart. One demo product (`TSHIRT-001`) is seeded. No authentication — anything
> can call `delete_product`.
> See the [suite README](../README.md#maturity-reference-implementations).

## Features

- **Product Search**: Search by name, SKU, category, tags with pagination
- **CRUD Operations**: Create, read, update, and delete products
- **Variant Management**: Handle product variants (size, color, etc.)
- **Stock Tracking**: Update and monitor inventory levels
- **Bulk Operations**: Update multiple product prices at once
- **Filtering**: Filter by price range, category, status, tags

## Available Tools

### search_products
Search products with advanced filtering options.

**Parameters:**
- `query` (string): Search term for name, SKU, or description
- `category` (string): Filter by category
- `tags` (array): Filter by tags
- `status` (enum): Filter by status (active, draft, archived)
- `minPrice` (number): Minimum price filter
- `maxPrice` (number): Maximum price filter
- `limit` (number): Results per page (default: 20)
- `offset` (number): Pagination offset (default: 0)

### get_product
Get detailed information about a specific product.

**Parameters:**
- `id` (string): Product ID
- `sku` (string): Product SKU (alternative to ID)

### create_product
Create a new product in the catalog.

**Parameters:**
- `sku` (string, required): Unique product SKU
- `name` (string, required): Product name
- `price` (number, required): Product price
- `description` (string): Product description
- `compareAtPrice` (number): Original price (for showing discounts)
- `category` (string): Product category
- `tags` (array): Product tags
- `variants` (array): Product variants
- `images` (array): Image URLs
- `status` (enum): Product status (active, draft, archived)

### update_product
Update an existing product.

**Parameters:**
- `id` (string, required): Product ID to update
- Additional fields to update (same as create_product)

### delete_product
Delete a product from the catalog.

**Parameters:**
- `id` (string, required): Product ID to delete

### bulk_update_prices
Update prices for multiple products at once.

**Parameters:**
- `updates` (array, required): Array of objects with id, price, compareAtPrice

### get_product_variants
Get all variants for a specific product.

**Parameters:**
- `productId` (string, required): Product ID

### update_variant_stock
Update stock quantity for a product variant.

**Parameters:**
- `productId` (string, required): Product ID
- `variantId` (string, required): Variant ID
- `stock` (number, required): New stock quantity

## Installation

```bash
npm install
```

## Usage

### With Claude Desktop

Add to your Claude Desktop config:

```json
{
  "mcpServers": {
    "product-catalog": {
      "command": "node",
      "args": ["/absolute/path/to/mcpServer.js"]
    }
  }
}
```

### Standalone

```bash
node mcpServer.js
```

## Example Usage

### Search for products

```javascript
// Search for t-shirts under $50
{
  "query": "t-shirt",
  "maxPrice": 50,
  "status": "active",
  "limit": 10
}
```

### Create a new product

```javascript
{
  "sku": "HOODIE-001",
  "name": "Premium Hoodie",
  "description": "Warm and comfortable hoodie",
  "price": 59.99,
  "compareAtPrice": 79.99,
  "category": "Apparel",
  "tags": ["clothing", "winter", "hoodie"],
  "variants": [
    { "id": "v1", "size": "M", "color": "Black", "stock": 50, "sku": "HOODIE-001-M-BLACK" },
    { "id": "v2", "size": "L", "color": "Black", "stock": 40, "sku": "HOODIE-001-L-BLACK" }
  ],
  "status": "active"
}
```

### Bulk update prices

```javascript
{
  "updates": [
    { "id": "1", "price": 24.99, "compareAtPrice": 29.99 },
    { "id": "2", "price": 34.99, "compareAtPrice": 44.99 }
  ]
}
```

## Data Model

### Product

```typescript
{
  id: string
  sku: string
  name: string
  description: string
  price: number
  compareAtPrice?: number
  category: string
  tags: string[]
  variants: Variant[]
  images: string[]
  status: 'active' | 'draft' | 'archived'
  createdAt: string
  updatedAt: string
}
```

### Variant

```typescript
{
  id: string
  size?: string
  color?: string
  stock: number
  sku: string
}
```

## Production Considerations

This server uses in-memory storage for demonstration. For production:

1. Replace with a real database (PostgreSQL, MongoDB, etc.)
2. Add authentication and authorization
3. Implement proper error handling and validation
4. Add rate limiting
5. Implement caching for search results
6. Add audit logging
7. Implement image upload handling
8. Add webhook support for inventory updates

## License

MIT
