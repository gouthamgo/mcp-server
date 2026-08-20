# Ecommerce MCP Servers

A suite of 8 MCP servers (71 tools total) covering the core domains of an ecommerce platform.

## Maturity: reference implementations

These servers are built to be **read, run, and adapted** — not deployed as-is. Every one of them:

- **Stores data in memory.** All state is lost when the process exits. There is no database.
- **Ships with seeded demo records** (one product, one order, one customer, one review, one discount code) so tools return something useful immediately.
- **Has no authentication, authorization, or rate limiting.** Any client that can reach the server can call any tool.
- **Stubs out external integrations.** No real Stripe charges, no real carrier APIs, no real shipping labels.

Two servers additionally return **fixed sample figures rather than computed results**:

- **`analytics-server`** — every tool returns hardcoded numbers. `get_sales_report` reports the same revenue regardless of the date range you pass; `get_conversion_funnel`, `get_cohort_analysis`, and `get_cart_abandonment` return static tables. Treat these as response-shape examples showing what the tools *would* return, not as analysis.
- **`shipping-server`** — rates come from a small hardcoded table, not live carrier quotes. Tracking numbers and label URLs are generated strings that point nowhere.

See [Production Considerations](#production-considerations) for what to replace.

## 🛍️ Overview

Each server is standalone and can be used independently or combined.

## 📦 Available Servers

### 1. Product Catalog Server
**Directory:** `product-catalog-server/`

Complete product management with CRUD operations, search, filtering, and variant support.

**Key Features:**
- Product search with advanced filtering
- Variant management (size, color, etc.)
- Bulk price updates
- Stock tracking per variant
- Category and tag-based organization

**Top Tools:**
- `search_products` - Search with filters
- `create_product` - Add new products
- `update_variant_stock` - Manage inventory
- `bulk_update_prices` - Batch price changes

---

### 2. Order Processing Server
**Directory:** `order-processing-server/`

End-to-end order lifecycle management from creation to fulfillment.

**Key Features:**
- Order creation and management
- Status tracking through lifecycle
- Fulfillment and shipping integration
- Cancellation and refund processing
- Order notes and history

**Top Tools:**
- `create_order` - Create new orders
- `fulfill_order` - Mark shipped with tracking
- `cancel_order` - Cancel with optional refund
- `calculate_order_metrics` - Sales reporting

---

### 3. Customer Management Server
**Directory:** `customer-management-server/`

Customer profiles, loyalty programs, and segmentation.

**Key Features:**
- Customer profile management
- Multiple shipping addresses
- Loyalty points and tier system
- Customer segmentation
- Preference management

**Top Tools:**
- `create_customer` - New customer profiles
- `update_loyalty_points` - Manage rewards
- `segment_customers` - Advanced segmentation
- `get_customer_orders` - Purchase history

---

### 4. Payment Processing Server
**Directory:** `payment-processing-server/`

Stripe-compatible payment processing with refunds and payment methods.

**Key Features:**
- Payment intent creation
- Payment capture and authorization
- Full and partial refunds
- Payment method management
- Fee calculation

**Top Tools:**
- `create_payment_intent` - Initiate payments
- `capture_payment` - Process authorized payments
- `refund_payment` - Issue refunds
- `calculate_fees` - Processing fee estimation

---

### 5. Shipping & Fulfillment Server
**Directory:** `shipping-server/`

Multi-carrier shipping rates, label generation, and tracking.

**Key Features:**
- Multi-carrier rate calculation
- Shipping label generation
- Package tracking
- Delivery date estimation
- Address validation

**Top Tools:**
- `calculate_shipping_rates` - Compare carrier rates
- `create_shipment` - Generate labels
- `track_shipment` - Real-time tracking
- `validate_address` - Address verification

---

### 6. Analytics Server
**Directory:** `analytics-server/`

Sales analytics, forecasting, and business intelligence.

**Key Features:**
- Sales reporting and metrics
- Product performance analysis
- Conversion funnel tracking
- Revenue forecasting
- Cohort analysis
- Cart abandonment analytics

**Top Tools:**
- `get_sales_report` - Revenue and sales data
- `get_product_performance` - Product metrics
- `get_conversion_funnel` - Funnel analysis
- `get_revenue_forecast` - Predictive analytics

---

### 7. Reviews & Ratings Server
**Directory:** `reviews-server/`

Product reviews, ratings, moderation, and sentiment analysis.

**Key Features:**
- Review submission and display
- Rating aggregation
- Review moderation
- Sentiment analysis
- Merchant responses
- Helpful voting

**Top Tools:**
- `submit_review` - Customer reviews
- `moderate_review` - Content moderation
- `get_review_statistics` - Rating metrics
- `analyze_sentiment` - Sentiment trends

---

### 8. Promotions & Discounts Server
**Directory:** `promotions-server/`

Discount codes, promotions, and loyalty rewards.

**Key Features:**
- Discount code creation
- Automatic discounts
- Usage limits and restrictions
- Loyalty points system
- Promotion analytics

**Top Tools:**
- `create_discount_code` - New promo codes
- `validate_discount_code` - Apply to cart
- `calculate_loyalty_points` - Rewards calculation
- `get_promotion_analytics` - Promotion performance

## 🚀 Quick Start

### Install All Servers

```bash
# Install dependencies for all servers
cd ecommerce-mcp-servers
for dir in */; do
  if [ -f "$dir/package.json" ]; then
    cd "$dir"
    npm install
    cd ..
  fi
done
```

### Run Individual Server

```bash
cd product-catalog-server
npm install
node mcpServer.js
```

### Configure with Claude Desktop

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "ecommerce-products": {
      "command": "node",
      "args": ["/absolute/path/to/product-catalog-server/mcpServer.js"]
    },
    "ecommerce-orders": {
      "command": "node",
      "args": ["/absolute/path/to/order-processing-server/mcpServer.js"]
    },
    "ecommerce-customers": {
      "command": "node",
      "args": ["/absolute/path/to/customer-management-server/mcpServer.js"]
    },
    "ecommerce-payments": {
      "command": "node",
      "args": ["/absolute/path/to/payment-processing-server/mcpServer.js"]
    },
    "ecommerce-shipping": {
      "command": "node",
      "args": ["/absolute/path/to/shipping-server/mcpServer.js"]
    },
    "ecommerce-analytics": {
      "command": "node",
      "args": ["/absolute/path/to/analytics-server/mcpServer.js"]
    },
    "ecommerce-reviews": {
      "command": "node",
      "args": ["/absolute/path/to/reviews-server/mcpServer.js"]
    },
    "ecommerce-promotions": {
      "command": "node",
      "args": ["/absolute/path/to/promotions-server/mcpServer.js"]
    }
  }
}
```

## 🎯 Use Cases

### Complete Ecommerce Platform
Combine all 8 servers for a full-featured ecommerce solution with AI-powered management.

### Headless Commerce
Use as backend services for headless ecommerce implementations.

### AI Shopping Assistants
Enable Claude to handle customer service, order management, and product recommendations.

### Business Intelligence
Leverage analytics server for AI-powered insights and forecasting.

### Marketing Automation
Use customer segmentation and promotions servers for targeted campaigns.

## 🏗️ Architecture

Each server follows the same architecture:

```
server-name/
├── mcpServer.js     # Main server implementation
├── package.json     # Dependencies and scripts
└── README.md        # Server-specific documentation
```

**Common Features:**
- In-memory data storage (replace with databases in production)
- Comprehensive error handling
- Input validation
- RESTful-style operations
- Detailed response formats

## 🔄 Data Flow Example

```
1. Customer searches products (Product Catalog Server)
   ↓
2. Adds items to cart and applies discount (Promotions Server)
   ↓
3. Creates order (Order Processing Server)
   ↓
4. Processes payment (Payment Processing Server)
   ↓
5. Calculates shipping (Shipping Server)
   ↓
6. Fulfills and ships order (Order Processing + Shipping)
   ↓
7. Customer leaves review (Reviews Server)
   ↓
8. Earns loyalty points (Customer Management Server)
   ↓
9. Analytics tracked (Analytics Server)
```

## 🛠️ Customization

### Adding Database Persistence

Replace in-memory Maps with your database:

```javascript
// Before
const products = new Map();

// After
import { ProductModel } from './models/Product.js';

async function getProduct(id) {
  return await ProductModel.findById(id);
}
```

### Adding Authentication

```javascript
// Add to server initialization
function validateApiKey(request) {
  const apiKey = request.headers['x-api-key'];
  if (apiKey !== process.env.API_KEY) {
    throw new Error('Unauthorized');
  }
}
```

### Integration with External Services

```javascript
// Example: Real Stripe integration
import Stripe from 'stripe';
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

async function createPaymentIntent(args) {
  return await stripe.paymentIntents.create({
    amount: args.amount,
    currency: args.currency
  });
}
```

## Production Considerations

To take any of these servers beyond a demo, you need at minimum items 1, 2 and 5.

1. **Replace In-Memory Storage** *(required)*
   - Every server holds state in a module-level `Map` that is lost on restart
   - Use PostgreSQL, MongoDB, or your preferred database
   - Implement proper indexing and add a caching layer (Redis)

2. **Add Authentication & Authorization** *(required)*
   - No server currently checks who is calling
   - Any client that can reach the process can call every tool, including
     `delete_product`, `refund_order`, and `refund_payment`

3. **Replace Stubbed Integrations** *(required for payments/shipping)*
   - `payment-processing-server` simulates Stripe; wire the real SDK before charging anyone
   - `shipping-server` uses a hardcoded rate table and fabricates tracking numbers
   - `analytics-server` returns fixed sample figures; point it at your real data warehouse

2. **Add Rate Limiting**
   ```javascript
   import rateLimit from 'express-rate-limit';

   const limiter = rateLimit({
     windowMs: 15 * 60 * 1000,
     max: 100
   });
   ```

3. **Implement Logging**
   ```javascript
   import winston from 'winston';

   const logger = winston.createLogger({
     level: 'info',
     format: winston.format.json(),
     transports: [
       new winston.transports.File({ filename: 'error.log', level: 'error' }),
       new winston.transports.File({ filename: 'combined.log' })
     ]
   });
   ```

4. **Add Monitoring**
   - Use PM2 for process management
   - Set up error tracking (Sentry)
   - Monitor performance metrics

## 🔒 Security

All servers include basic security patterns. For production:

- ✅ Environment variable configuration
- ✅ Input validation
- ✅ Error handling
- ⚠️ Add authentication/authorization
- ⚠️ Implement rate limiting
- ⚠️ Add request signing
- ⚠️ Enable HTTPS only
- ⚠️ Sanitize all inputs
- ⚠️ Implement audit logging

See the [Security Guide](../SECURITY.md) for detailed best practices.

## 🧪 Testing

`smoke-test.mjs` boots every server, performs the MCP `initialize` handshake,
lists its tools, asserts the expected tool count, and runs happy-path calls
against the seeded data.

```bash
# Install dependencies for all servers first
for dir in */; do (cd "$dir" && npm install); done

node smoke-test.mjs
```

Expected output:

```
PASS  product-catalog-server (8 tools)
PASS  order-processing-server (10 tools)
PASS  customer-management-server (9 tools)
PASS  payment-processing-server (9 tools)
PASS  shipping-server (8 tools)
PASS  analytics-server (8 tools)
PASS  reviews-server (9 tools)
PASS  promotions-server (10 tools)

8 servers, 71 tools, 0 failures
```

It exits non-zero on failure, so it works as a CI gate. Note that it only covers
happy paths against seeded data — it is not a substitute for unit tests on the
logic you add when replacing the storage layer.

To test a single server interactively, run it and connect with Claude Desktop or
Postman Desktop:

```bash
cd product-catalog-server
node mcpServer.js
```

## 📚 Documentation

- [Main Repository README](../README.md)
- [How to Build MCP Servers](../HOW_TO_BUILD_MCP_SERVERS.md)
- [Security Best Practices](../SECURITY.md)
- [Testing Guide](../TESTING_GUIDE.md)
- [Troubleshooting](../TROUBLESHOOTING.md)

## 🤝 Contributing

Contributions welcome! Areas for improvement:

- Database integration examples
- Authentication middleware
- Webhook support
- Additional payment providers
- More shipping carriers
- Advanced analytics algorithms
- Machine learning integrations

## 📄 License

MIT License - See individual server files for details.

## 🆘 Support

For issues or questions:
- Check server-specific README files
- Review the troubleshooting guide
- Open an issue on GitHub

---

**Built for the MCP community** - Start with one server or use them all! 🚀
