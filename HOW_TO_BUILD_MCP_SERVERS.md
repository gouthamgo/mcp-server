# How to Build MCP Servers

This guide explains how to build Model Context Protocol (MCP) servers, with examples from this repository.

## Table of Contents
- [What is MCP?](#what-is-mcp)
- [MCP Server Architecture](#mcp-server-architecture)
- [Building a Node.js MCP Server](#building-a-nodejs-mcp-server)
- [Building a Python MCP Server](#building-a-python-mcp-server)
- [Creating Custom Tools](#creating-custom-tools)
- [Transport Options](#transport-options)
- [Best Practices](#best-practices)

---

## What is MCP?

The Model Context Protocol (MCP) is a standardized protocol that allows AI assistants (like Claude) to interact with external tools and services. MCP servers expose functionality as "tools" that AI models can invoke.

**Key Benefits:**
- Standardized interface for AI-tool integration
- Works with multiple AI clients (Claude Desktop, Postman, etc.)
- Supports various transport mechanisms (STDIO, SSE, HTTP)
- Enables AI assistants to interact with APIs, databases, and services

---

## MCP Server Architecture

An MCP server consists of:

1. **Server Instance** - Handles the MCP protocol
2. **Tools** - Functions that the AI can call
3. **Tool Definitions** - JSON schemas describing tool parameters
4. **Transport Layer** - Communication method (STDIO, SSE, etc.)
5. **Request Handlers** - Logic for `listTools` and `callTool` requests

```
┌─────────────────────────────────────┐
│         AI Client (Claude)          │
└──────────────┬──────────────────────┘
               │ MCP Protocol
┌──────────────▼──────────────────────┐
│         MCP Server                  │
│  ┌──────────────────────────────┐   │
│  │  Request Handlers            │   │
│  │  - listTools                 │   │
│  │  - callTool                  │   │
│  └──────────────────────────────┘   │
│  ┌──────────────────────────────┐   │
│  │  Tool Registry               │   │
│  │  - Tool 1                    │   │
│  │  - Tool 2                    │   │
│  │  - Tool N                    │   │
│  └──────────────────────────────┘   │
└──────────────┬──────────────────────┘
               │
┌──────────────▼──────────────────────┐
│    External Services/APIs           │
└─────────────────────────────────────┘
```

---

## Building a Node.js MCP Server

### 1. Setup Project

```bash
npm init -y
npm install @modelcontextprotocol/sdk dotenv
```

### 2. Create Basic Server Structure

**File: `mcpServer.js`**

```javascript
#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const SERVER_NAME = "my-mcp-server";

// Initialize server
const server = new Server(
  {
    name: SERVER_NAME,
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Define your tools
const tools = [
  {
    name: "example_tool",
    description: "An example tool that does something useful",
    inputSchema: {
      type: "object",
      properties: {
        input: {
          type: "string",
          description: "Input parameter",
        },
      },
      required: ["input"],
    },
  },
];

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools,
}));

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const toolName = request.params.name;

  if (toolName === "example_tool") {
    const result = await executeExampleTool(request.params.arguments);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }

  throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${toolName}`);
});

async function executeExampleTool(args) {
  // Your tool logic here
  return { status: "success", input: args.input };
}

// Connect and start server
async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP Server running on STDIO");
}

run().catch(console.error);
```

### 3. Make it Executable

```bash
chmod +x mcpServer.js
```

### 4. Test with Claude Desktop

Add to Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "my-server": {
      "command": "node",
      "args": ["/absolute/path/to/mcpServer.js"]
    }
  }
}
```

---

## Building a Python MCP Server

### 1. Using Gradio (Simpler Approach)

**Example from this repository:** `ai-shopping-assistant/vton_server.py:1-52`

```python
import gradio as gr

def my_tool_function(param1: str, param2: str):
    """
    A tool that does something useful.

    Args:
        param1: First parameter description
        param2: Second parameter description
    """
    # Your logic here
    result = f"Processed {param1} and {param2}"
    return result

# Create Gradio interface
mcp_interface = gr.Interface(
    my_tool_function,
    inputs=[
        gr.Textbox(label="Parameter 1"),
        gr.Textbox(label="Parameter 2")
    ],
    outputs=gr.Textbox(label="Result"),
    title="My MCP Server",
    description="Description of what this server does"
)

if __name__ == "__main__":
    mcp_interface.launch(
        mcp_server=True,
        server_name="127.0.0.1",
        server_port=7860,
        share=False
    )
```

### 2. Using Python MCP SDK (Advanced)

```python
from mcp.server import Server
from mcp.types import Tool, TextContent

server = Server("my-python-server")

@server.list_tools()
async def list_tools() -> list[Tool]:
    return [
        Tool(
            name="my_tool",
            description="Does something useful",
            inputSchema={
                "type": "object",
                "properties": {
                    "input": {"type": "string"}
                },
                "required": ["input"]
            }
        )
    ]

@server.call_tool()
async def call_tool(name: str, arguments: dict) -> list[TextContent]:
    if name == "my_tool":
        result = process_input(arguments["input"])
        return [TextContent(type="text", text=result)]
    raise ValueError(f"Unknown tool: {name}")

def process_input(input_str: str) -> str:
    # Your logic here
    return f"Processed: {input_str}"

if __name__ == "__main__":
    server.run()
```

---

## Creating Custom Tools

### Tool Structure

Each tool needs:

1. **Name** - Unique identifier
2. **Description** - What the tool does (used by AI to decide when to call it)
3. **Input Schema** - JSON Schema defining parameters
4. **Execution Function** - The actual implementation

### Example: API Integration Tool

**File: `tools/api-example.js`**

```javascript
const executeFunction = async ({ endpoint, method = "GET", body = null }) => {
  const url = `https://api.example.com/${endpoint}`;

  try {
    const options = {
      method: method,
      headers: {
        'Authorization': `Bearer ${process.env.API_KEY}`,
        'Content-Type': 'application/json'
      }
    };

    if (body && method !== "GET") {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Error calling API:', error);
    return { error: error.message };
  }
};

const apiTool = {
  function: executeFunction,
  definition: {
    type: 'function',
    function: {
      name: 'call_api',
      description: 'Make API calls to the example service',
      parameters: {
        type: 'object',
        properties: {
          endpoint: {
            type: 'string',
            description: 'API endpoint path (e.g., "users/123")'
          },
          method: {
            type: 'string',
            enum: ['GET', 'POST', 'PUT', 'DELETE'],
            description: 'HTTP method'
          },
          body: {
            type: 'object',
            description: 'Request body for POST/PUT requests'
          }
        },
        required: ['endpoint']
      }
    }
  }
};

export { apiTool };
```

### Tool Discovery Pattern

**File: `lib/tools.js`**

```javascript
import { toolPaths } from '../tools/paths.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function discoverTools() {
  const tools = [];

  for (const toolPath of toolPaths) {
    const fullPath = path.join(__dirname, '..', 'tools', toolPath);
    const module = await import(fullPath);

    if (module.apiTool) {
      tools.push(module.apiTool);
    }
  }

  return tools;
}
```

**File: `tools/paths.js`**

```javascript
export const toolPaths = [
  'api-example.js',
  'database/query.js',
  'external-service/action.js'
];
```

---

## Transport Options

### 1. STDIO (Standard Input/Output)

**Best for:** Claude Desktop, CLI clients

```javascript
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const transport = new StdioServerTransport();
await server.connect(transport);
```

### 2. SSE (Server-Sent Events)

**Best for:** Web clients, HTTP-based integrations

**Example from this repository:** `postman-mcp-server/mcpServer.js:87-136`

```javascript
import express from "express";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";

const app = express();

app.get("/sse", async (req, res) => {
  const server = new Server({
    name: "sse-server",
    version: "1.0.0"
  }, {
    capabilities: { tools: {} }
  });

  const transport = new SSEServerTransport("/messages", res);
  await server.connect(transport);
});

app.post("/messages", async (req, res) => {
  // Handle incoming messages
});

app.listen(3001, () => {
  console.log("SSE Server running on port 3001");
});
```

### 3. HTTP/REST (Custom Implementation)

**Best for:** Maximum flexibility, custom protocols

```javascript
app.post("/tools/list", async (req, res) => {
  const tools = await discoverTools();
  res.json({ tools });
});

app.post("/tools/call", async (req, res) => {
  const { toolName, arguments } = req.body;
  const result = await executeTool(toolName, arguments);
  res.json(result);
});
```

---

## Best Practices

### 1. Error Handling

Always wrap tool execution in try-catch blocks:

```javascript
try {
  const result = await tool.function(args);
  return {
    content: [{
      type: "text",
      text: JSON.stringify(result, null, 2)
    }]
  };
} catch (error) {
  console.error(`Tool error:`, error);
  throw new McpError(
    ErrorCode.InternalError,
    `Tool execution failed: ${error.message}`
  );
}
```

### 2. Parameter Validation

Validate required parameters:

```javascript
const requiredParams = tool.definition.function.parameters.required || [];
for (const param of requiredParams) {
  if (!(param in args)) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `Missing required parameter: ${param}`
    );
  }
}
```

### 3. Environment Variables

Store sensitive data in `.env`:

```bash
API_KEY=your_secret_key
DATABASE_URL=postgresql://localhost/db
```

```javascript
import dotenv from 'dotenv';
dotenv.config();

const apiKey = process.env.API_KEY;
```

### 4. Descriptive Tool Definitions

Write clear descriptions that help AI understand when to use the tool:

```javascript
{
  name: "search_database",
  description: "Search the product database by name, category, or SKU. Returns matching products with pricing and inventory information.",
  // ... parameters
}
```

### 5. Logging

Log to stderr (not stdout) in STDIO mode:

```javascript
console.error("[INFO] Tool executed successfully");
console.error("[ERROR] Failed to connect:", error);
```

### 6. Timeouts

Add timeouts for external API calls:

```javascript
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 5000);

try {
  const response = await fetch(url, {
    signal: controller.signal
  });
} finally {
  clearTimeout(timeout);
}
```

### 7. Response Formatting

Return structured, parseable data:

```javascript
return {
  status: "success",
  data: result,
  timestamp: new Date().toISOString()
};
```

---

## Examples from This Repository

### 1. Salesforce Marketing Cloud Integration

See `postman-mcp-server/tools/salesforce-developers/salesforce-marketing-cloud-ap-is/request-sfmc-token.js:1-82` for a complete example of:
- OAuth token request
- Error handling
- Parameter validation
- API integration

### 2. Virtual Try-On Server

See `ai-shopping-assistant/vton_server.py:1-52` for:
- Python Gradio implementation
- File handling
- AI model integration
- MCP server setup

### 3. Multi-Tool Server

See `postman-mcp-server/mcpServer.js:1-164` for:
- Tool discovery
- Multiple transport support (STDIO + SSE)
- Request routing
- Server lifecycle management

---

## Testing Your MCP Server

### 1. Manual Testing with Postman

1. Download Postman Desktop
2. Create an MCP Request
3. Set type to STDIO
4. Command: `node /path/to/mcpServer.js`
5. Click Connect
6. Test each tool

### 2. Testing with Claude Desktop

1. Add server to config
2. Restart Claude Desktop
3. Check for green indicator
4. Test in conversation

### 3. Unit Testing

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert';

describe('Tool Execution', () => {
  it('should execute example_tool successfully', async () => {
    const result = await executeExampleTool({ input: "test" });
    assert.equal(result.status, "success");
  });
});
```

---

## Deployment Options

### 1. Local Development
```bash
node mcpServer.js
```

### 2. Docker (from this repository)

```dockerfile
FROM node:22.12-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENTRYPOINT ["node", "mcpServer.js"]
```

```bash
docker build -t my-mcp-server .
docker run -i --rm --env-file=.env my-mcp-server
```

### 3. Production Server

```bash
pm2 start mcpServer.js --name mcp-server
pm2 save
pm2 startup
```

---

## Resources

- [MCP Specification](https://modelcontextprotocol.io/)
- [Postman MCP Generator](https://postman.com/explore/mcp-generator)
- [Claude Desktop Setup](https://docs.anthropic.com/claude/docs)
- [@modelcontextprotocol/sdk](https://www.npmjs.com/package/@modelcontextprotocol/sdk)

---

## Next Steps

1. Start with a simple single-tool server
2. Test with Claude Desktop or Postman
3. Add error handling and logging
4. Expand with additional tools
5. Deploy to production
6. Monitor and iterate

Happy building!
