# MCP Server Repository

A comprehensive collection of Model Context Protocol (MCP) servers with complete documentation and best practices.

![MCP Server Architecture](image.png)

## 📚 Overview

This repository contains two production-ready MCP server implementations along with extensive documentation for building your own MCP servers:

1. **AI Shopping Assistant** - Virtual try-on server using Gradio and HuggingFace
2. **Salesforce Marketing Cloud Integration** - Node.js-based MCP server for SFMC APIs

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

### 1. AI Shopping Assistant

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

### 2. Salesforce Marketing Cloud MCP Server

**Purpose:** Integration with Salesforce Marketing Cloud APIs

**Location:** `postman-mcp-server/`

**Available Tools:**
1. **`request_sfmc_token`** - Request OAuth access tokens
2. **`get_user_info`** - Retrieve user information
3. **`get_base_urls`** - Get SFMC API base URLs

**Technology:** Node.js, Express, MCP SDK

**Architecture:**
```
mcpServer.js         # Main server
├── lib/
│   └── tools.js     # Tool discovery
├── tools/
│   ├── paths.js     # Tool registry
│   └── salesforce-developers/
│       └── salesforce-marketing-cloud-ap-is/
│           ├── request-sfmc-token.js
│           ├── get-user-info.js
│           └── get-base-ur-ls.js
└── commands/
    └── tools.js     # CLI commands
```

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

Run tests for the servers:

```bash
# Node.js server tests
cd postman-mcp-server
npm test

# With coverage
npm run test:coverage

# Load testing
npm run test:load
```

See the [Testing Guide](TESTING_GUIDE.md) for comprehensive testing strategies.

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
│   └── vton_server.py              # Virtual try-on MCP server
├── postman-mcp-server/
│   ├── mcpServer.js                # Main SFMC MCP server
│   ├── index.js                    # CLI entry point
│   ├── lib/
│   │   └── tools.js                # Tool discovery
│   ├── tools/
│   │   ├── paths.js                # Tool registry
│   │   └── salesforce-developers/ # SFMC tools
│   ├── package.json
│   ├── Dockerfile
│   └── README.md
├── HOW_TO_BUILD_MCP_SERVERS.md     # Complete building guide
├── TROUBLESHOOTING.md              # Problem solving guide
├── SECURITY.md                     # Security best practices
├── ADVANCED_PATTERNS.md            # Advanced architectures
├── TESTING_GUIDE.md                # Testing strategies
└── README.md                       # This file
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

- **2025-11-18:** Added comprehensive documentation suite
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
