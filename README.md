# MCP Server Repository

A comprehensive collection of Model Context Protocol (MCP) servers with complete documentation and best practices.

![MCP Server Architecture](image.png)

## 📚 Overview

This repository contains **10 MCP server implementations** along with extensive documentation for building your own MCP servers.

> **Note on maturity:** the 8 ecommerce servers are **reference implementations**, not a production system. They store data in memory (everything resets on restart), ship with seeded demo records, and have no authentication, persistence, or rate limiting. The analytics server returns fixed sample figures rather than computing over real data. They are built to be read, run, and adapted — swap the storage layer and add auth before putting them in front of real traffic. See [Production Considerations](ecommerce-mcp-servers/README.md#production-considerations).

**Demo Servers:**
1. **AI Shopping Assistant** - Virtual try-on server using Gradio and HuggingFace
2. **Salesforce Marketing Cloud Integration** - Node.js-based MCP server for SFMC APIs

**Complete Ecommerce Suite (8 specialized servers):**
3. **Product Catalog** - Product management, search, variants, inventory
4. **Order Processing** - Order lifecycle, fulfillment, tracking, refunds
5. **Customer Management** - CRM, loyalty programs, segmentation
6. **Payment Processing** - Stripe-compatible payments and refunds
7. **Shipping & Fulfillment** - Multi-carrier rates, labels, tracking
8. **Analytics** - Sales reports, forecasting, business intelligence
9. **Reviews & Ratings** - Product reviews, moderation, sentiment
10. **Promotions & Discounts** - Promo codes, loyalty, automatic discounts

## 🚀 Quick Start

### AI Shopping Assistant (Python)

```bash
cd ai-shopping-assistant
pip install gradio gradio_client
python vton_server.py
```

### Salesforce Marketing Cloud Server (Node.js)

```bash
cd postman-mcp-server
npm install
cp .env.example .env
# Edit .env with your credentials
node mcpServer.js
```

## 📖 Documentation

### Core Guides

- **[How to Build MCP Servers](HOW_TO_BUILD_MCP_SERVERS.md)** - Complete guide from scratch to production
  - MCP architecture and concepts
  - Node.js and Python implementations
  - Creating custom tools
  - Transport options (STDIO, SSE, HTTP)
  - Best practices and deployment

- **[Troubleshooting Guide](TROUBLESHOOTING.md)** - Solutions to common issues
  - Connection problems
  - Tool execution errors
  - Authentication issues
  - Performance optimization
  - Debugging techniques

- **[Security Best Practices](SECURITY.md)** - Keep your servers secure
  - Authentication & authorization
  - Input validation
  - Secrets management
  - API security
  - Network security
  - Deployment security

- **[Advanced Patterns](ADVANCED_PATTERNS.md)** - Production-grade architectures
  - Multi-tool orchestration
  - State management
  - Caching strategies
  - Streaming responses
  - Plugin architecture
  - Database integration
  - Event-driven patterns

- **[Testing Guide](TESTING_GUIDE.md)** - Comprehensive testing strategies
  - Unit testing
  - Integration testing
  - End-to-end testing
  - Load testing
  - Security testing
  - CI/CD integration

### Project-Specific Documentation

- **[Postman MCP Server README](postman-mcp-server/README.md)** - Setup and usage for the SFMC integration

## 🛠️ Available MCP Servers

### Demo Application Servers

#### 1. AI Shopping Assistant

**Purpose:** Virtual try-on functionality using AI

**Location:** `ai-shopping-assistant/vton_server.py`

**Features:**
- AI-powered virtual clothing try-on
- Uses IDM-VTON model from HuggingFace
- Gradio-based web interface
- MCP server integration

**Technology:** Python, Gradio, HuggingFace Client

**Usage:**
```python
from gradio_client import Client, handle_file

client = Client("yisol/IDM-VTON")
output = client.predict(
    dict={"background": handle_file(model_img)},
    garm_img=handle_file(garment_img),
    api_name="/tryon"
)
```

#### 2. Salesforce Marketing Cloud MCP Server

**Purpose:** Integration with Salesforce Marketing Cloud APIs

**Location:** `postman-mcp-server/`

**Available Tools:**
1. **`request_sfmc_token`** - Request OAuth access tokens
2. **`get_user_info`** - Retrieve user information
3. **`get_base_urls`** - Get SFMC API base URLs

**Technology:** Node.js, Express, MCP SDK

---

### 🛍️ Ecommerce Suite (8 Reference Servers, 71 Tools)

**Location:** `ecommerce-mcp-servers/`

A collection of specialized MCP servers covering the core domains of an ecommerce platform. Each server is standalone, runs on its own, and is documented individually. All 8 are in-memory reference implementations — see the maturity note above.

**[📖 Full Ecommerce Suite Documentation →](ecommerce-mcp-servers/README.md)**

#### Quick Overview:

| Server | Purpose | Tools | Key Features |
|--------|---------|-------|--------------|
| **[Product Catalog](ecommerce-mcp-servers/product-catalog-server/)** | Product management | 8 | Search, variants, bulk ops, inventory |
| **[Order Processing](ecommerce-mcp-servers/order-processing-server/)** | Order lifecycle | 10 | Create, fulfill, cancel, refund, metrics |
| **[Customer Management](ecommerce-mcp-servers/customer-management-server/)** | CRM & loyalty | 9 | Profiles, segments, loyalty, addresses |
| **[Payment Processing](ecommerce-mcp-servers/payment-processing-server/)** | Payments & refunds | 9 | Stripe-compatible, intents, methods |
| **[Shipping](ecommerce-mcp-servers/shipping-server/)** | Fulfillment | 8 | Rates, labels, tracking, validation |
| **[Analytics](ecommerce-mcp-servers/analytics-server/)** | Business intelligence | 8 | Reports, forecasts, cohorts, funnels |
| **[Reviews](ecommerce-mcp-servers/reviews-server/)** | Reviews & ratings | 9 | Submit, moderate, sentiment, stats |
| **[Promotions](ecommerce-mcp-servers/promotions-server/)** | Discounts & loyalty | 10 | Codes, validation, points, analytics |

#### Quick Start Ecommerce Servers:

```bash
# Install all ecommerce servers
cd ecommerce-mcp-servers
for dir in */; do (cd "$dir" && npm install); done

# Run a specific server
cd product-catalog-server
node mcpServer.js
```

#### Example Claude Desktop Config:

```json
{
  "mcpServers": {
    "ecommerce-products": {
      "command": "node",
      "args": ["/path/to/ecommerce-mcp-servers/product-catalog-server/mcpServer.js"]
    },
    "ecommerce-orders": {
      "command": "node",
      "args": ["/path/to/ecommerce-mcp-servers/order-processing-server/mcpServer.js"]
    },
    "ecommerce-customers": {
      "command": "node",
      "args": ["/path/to/ecommerce-mcp-servers/customer-management-server/mcpServer.js"]
    }
  }
}
```

**Use Cases:**
- **Complete Ecommerce Platform:** Combine all 8 servers for full-featured online store
- **Headless Commerce:** Use as backend for modern headless implementations
- **AI Shopping Assistant:** Enable Claude to manage products, orders, customers
- **Business Intelligence:** Analytics and forecasting with AI insights
- **Marketing Automation:** Customer segmentation and targeted promotions

## 🔧 Installation & Setup

### Prerequisites

**For Node.js servers:**
- Node.js 18+ (20+ recommended)
- npm or yarn

**For Python servers:**
- Python 3.8+
- pip

### Clone Repository

```bash
git clone https://github.com/gouthamgo/mcp-server.git
cd mcp-server
```

### Environment Variables

Create a `.env` file in the respective server directory:

```bash
# For SFMC Server
SALESFORCE_CLIENT_ID=your_client_id
SALESFORCE_CLIENT_SECRET=your_client_secret
SALESFORCE_SUBDOMAIN=your_subdomain

# For other integrations
API_KEY=your_api_key
DATABASE_URL=postgresql://localhost/dbname
```

## 🔌 Connecting to Claude Desktop

### Add to Claude Desktop Config

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`

**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "sfmc-server": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-server/postman-mcp-server/mcpServer.js"]
    },
    "vton-server": {
      "command": "python",
      "args": ["/absolute/path/to/mcp-server/ai-shopping-assistant/vton_server.py"]
    }
  }
}
```

Restart Claude Desktop to activate the servers.

## 📝 Creating Your Own Tools

### Node.js Tool Template

```javascript
// tools/my-tool.js
const executeFunction = async ({ param1, param2 }) => {
  try {
    // Your logic here
    const result = await someApiCall(param1, param2);
    return { status: 'success', data: result };
  } catch (error) {
    return { error: error.message };
  }
};

const apiTool = {
  function: executeFunction,
  definition: {
    type: 'function',
    function: {
      name: 'my_tool',
      description: 'Description of what this tool does',
      parameters: {
        type: 'object',
        properties: {
          param1: {
            type: 'string',
            description: 'Parameter description'
          },
          param2: {
            type: 'number',
            description: 'Another parameter'
          }
        },
        required: ['param1']
      }
    }
  }
};

export { apiTool };
```

### Python Tool Template (Gradio)

```python
import gradio as gr

def my_tool_function(param1: str, param2: int):
    """
    Description of what this tool does.

    Args:
        param1: Parameter description
        param2: Another parameter
    """
    # Your logic here
    result = process_data(param1, param2)
    return result

interface = gr.Interface(
    my_tool_function,
    inputs=[
        gr.Textbox(label="Parameter 1"),
        gr.Number(label="Parameter 2")
    ],
    outputs=gr.Textbox(label="Result"),
    title="My MCP Tool"
)

if __name__ == "__main__":
    interface.launch(mcp_server=True)
```

## 🧪 Testing

The ecommerce suite ships with a smoke test that boots each server, performs the
MCP handshake, lists its tools, and runs happy-path calls against the seeded data:

```bash
cd ecommerce-mcp-servers
for dir in */; do (cd "$dir" && npm install); done
node smoke-test.mjs
```

Expected output:

```
PASS  product-catalog-server (8 tools)
PASS  order-processing-server (10 tools)
...
8 servers, 71 tools, 0 failures
```

The other servers (`postman-mcp-server`, `ai-shopping-assistant`) have no
automated tests yet — test them manually with Postman Desktop or Claude Desktop.

[TESTING_GUIDE.md](TESTING_GUIDE.md) is a **reference for strategies you can
adopt**; the unit/integration/load suites it describes are patterns to copy, not
suites that currently exist in this repository.

## 🐳 Docker Deployment

```bash
# Build
docker build -t my-mcp-server postman-mcp-server/

# Run
docker run -i --rm --env-file=.env my-mcp-server
```

**Claude Desktop Docker config:**

```json
{
  "mcpServers": {
    "my-server": {
      "command": "docker",
      "args": ["run", "-i", "--rm", "--env-file=.env", "my-mcp-server"]
    }
  }
}
```

## 🔒 Security

This repository follows security best practices:

- ✅ No hardcoded credentials
- ✅ Environment variable configuration
- ✅ Input validation
- ✅ Rate limiting patterns
- ✅ Error handling without information leakage
- ✅ HTTPS enforcement
- ✅ Docker security configurations

See the [Security Guide](SECURITY.md) for detailed security practices.

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📚 Additional Resources

### MCP Protocol
- [MCP Specification](https://modelcontextprotocol.io/)
- [MCP SDK Documentation](https://github.com/anthropics/anthropic-sdk-typescript)

### Tools & Services
- [Postman MCP Generator](https://postman.com/explore/mcp-generator)
- [Claude Desktop](https://claude.ai/download)
- [Postman Desktop](https://www.postman.com/downloads/)

### Community
- [Postman Discord](https://discord.gg/PQAWcPkprM) - #mcp-lab channel
- [Anthropic Discord](https://discord.gg/claude)

## 📊 Project Structure

```
mcp-server/
├── ai-shopping-assistant/
│   └── vton_server.py                      # Virtual try-on MCP server
├── postman-mcp-server/
│   ├── mcpServer.js                        # SFMC MCP server
│   ├── lib/tools.js                        # Tool discovery
│   └── tools/salesforce-developers/        # SFMC tools
├── ecommerce-mcp-servers/
│   ├── README.md                           # Ecommerce suite overview
│   ├── product-catalog-server/
│   │   ├── mcpServer.js                    # Product management
│   │   └── package.json
│   ├── order-processing-server/
│   │   ├── mcpServer.js                    # Order lifecycle
│   │   └── package.json
│   ├── customer-management-server/
│   │   ├── mcpServer.js                    # CRM & loyalty
│   │   └── package.json
│   ├── payment-processing-server/
│   │   ├── mcpServer.js                    # Payments & refunds
│   │   └── package.json
│   ├── shipping-server/
│   │   ├── mcpServer.js                    # Shipping & fulfillment
│   │   └── package.json
│   ├── analytics-server/
│   │   ├── mcpServer.js                    # Business intelligence
│   │   └── package.json
│   ├── reviews-server/
│   │   ├── mcpServer.js                    # Reviews & ratings
│   │   └── package.json
│   └── promotions-server/
│       ├── mcpServer.js                    # Discounts & loyalty
│       └── package.json
├── HOW_TO_BUILD_MCP_SERVERS.md             # Complete building guide
├── TROUBLESHOOTING.md                      # Problem solving guide
├── SECURITY.md                             # Security best practices
├── ADVANCED_PATTERNS.md                    # Advanced architectures
├── TESTING_GUIDE.md                        # Testing strategies
└── README.md                               # This file
```

## 🎯 Use Cases

### For Developers
- Learn how to build MCP servers
- Reference implementations for common patterns
- Best practices and security guidelines

### For AI Integration
- Connect Claude to Salesforce Marketing Cloud
- Add virtual try-on capabilities to AI assistants
- Extend with custom tools and integrations

### For Production
- Production-ready server implementations
- Docker deployment configurations
- Testing and monitoring strategies

## 📄 License

MIT License - see individual project files for details.

## 🆘 Support

- **Issues:** [GitHub Issues](https://github.com/gouthamgo/mcp-server/issues)
- **Documentation:** See guides in this repository
- **Community:** Join the Postman or Claude Discord servers

## 🔄 Recent Updates

- **2026-08-20:** Added ecommerce MCP server suite (8 reference servers, 71 tools, smoke-tested)
  - Product Catalog Server - Product management with variants and inventory
  - Order Processing Server - Complete order lifecycle management
  - Customer Management Server - CRM with loyalty and segmentation
  - Payment Processing Server - Stripe-compatible payment processing
  - Shipping Server - Multi-carrier rates, labels, and tracking
  - Analytics Server - Sales reports and business intelligence
  - Reviews Server - Product reviews with sentiment analysis
  - Promotions Server - Discount codes and loyalty programs

- **2026-08-20:** Added documentation suite
  - How to Build MCP Servers guide
  - Troubleshooting guide
  - Security best practices
  - Advanced patterns
  - Testing guide

- **Previous:** Virtual try-on app implementation
- **Previous:** SFMC MCP server integration

---

**Built with ❤️ for the MCP community**

For more information, start with the [How to Build MCP Servers](HOW_TO_BUILD_MCP_SERVERS.md) guide!
