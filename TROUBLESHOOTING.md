# MCP Server Troubleshooting Guide

Common issues and solutions when building and deploying MCP servers.

## Table of Contents
- [Connection Issues](#connection-issues)
- [Tool Execution Errors](#tool-execution-errors)
- [Authentication Problems](#authentication-problems)
- [Performance Issues](#performance-issues)
- [Development Issues](#development-issues)
- [Debugging Techniques](#debugging-techniques)

---

## Connection Issues

### Claude Desktop Cannot Connect to MCP Server

**Symptoms:**
- Red indicator next to server name
- "Failed to connect" error
- Server not appearing in tool list

**Solutions:**

#### 1. Check Node Version
```bash
node --version  # Should be v18.0.0 or higher
which node      # Get absolute path
```

MCP servers require Node.js 18+ for native `fetch` support. Update your Claude Desktop config:

```json
{
  "mcpServers": {
    "my-server": {
      "command": "/usr/local/bin/node",  // Use absolute path
      "args": ["/absolute/path/to/mcpServer.js"]
    }
  }
}
```

#### 2. Verify File Paths
All paths in Claude Desktop config must be absolute:

```bash
# Get absolute path to node
which node

# Get absolute path to server
realpath mcpServer.js
```

#### 3. Check File Permissions
```bash
chmod +x mcpServer.js
ls -l mcpServer.js  # Should show executable permission
```

#### 4. Test Server Manually
```bash
# Run server directly to see error messages
node mcpServer.js

# Should show initialization messages, not errors
```

#### 5. Check Logs
```bash
# macOS
tail -f ~/Library/Logs/Claude/mcp*.log

# Windows
# Check Event Viewer or Claude app logs

# Linux
tail -f ~/.config/Claude/logs/mcp*.log
```

### Server Connects but Tools Not Showing

**Cause:** Tool discovery or registration issue

**Solutions:**

1. Verify `listTools` handler is registered:
```javascript
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: await discoverTools()
}));
```

2. Check tool format:
```javascript
// Correct format
{
  name: "tool_name",
  description: "Tool description",
  inputSchema: {
    type: "object",
    properties: { /* ... */ },
    required: []
  }
}
```

3. Test tool discovery:
```bash
node index.js tools  # Should list all tools
```

### SSE Server Connection Timeout

**Symptoms:**
- Server starts but clients can't connect
- Timeout errors after 30 seconds

**Solutions:**

1. Check port is available:
```bash
lsof -i :3001  # Check if port is in use
```

2. Verify firewall settings:
```bash
# macOS
sudo pfctl -sa | grep 3001

# Linux
sudo ufw status | grep 3001
```

3. Test endpoint manually:
```bash
curl http://localhost:3001/sse
```

---

## Tool Execution Errors

### "Unknown tool" Error

**Cause:** Tool name mismatch between definition and handler

**Solution:**

Ensure tool names match exactly:

```javascript
// Definition
{
  name: "get_user_info",  // Must match exactly
  // ...
}

// Handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "get_user_info") {  // Must match
    // ...
  }
});
```

### "Missing required parameter" Error

**Cause:** Required parameter not provided by client

**Solution:**

1. Add parameter validation:
```javascript
const requiredParams = tool.definition.function.parameters.required || [];
for (const param of requiredParams) {
  if (!(param in args)) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `Missing required parameter: ${param}. Received: ${JSON.stringify(args)}`
    );
  }
}
```

2. Make parameters optional if they have defaults:
```javascript
{
  parameters: {
    type: "object",
    properties: {
      limit: {
        type: "number",
        description: "Results limit (default: 10)",
        default: 10
      }
    },
    required: []  // Don't require if there's a default
  }
}
```

### Tool Executes but Returns Error

**Common causes:**

#### 1. Network/API Errors
```javascript
try {
  const response = await fetch(url, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API error (${response.status}): ${errorText}`);
  }

  return await response.json();
} catch (error) {
  console.error('API call failed:', error);

  // Return structured error
  return {
    error: true,
    message: error.message,
    statusCode: error.statusCode || 500
  };
}
```

#### 2. Timeout Issues
```javascript
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 10000);

try {
  const response = await fetch(url, {
    signal: controller.signal
  });
  // ... process response
} catch (error) {
  if (error.name === 'AbortError') {
    return { error: 'Request timeout after 10 seconds' };
  }
  throw error;
} finally {
  clearTimeout(timeoutId);
}
```

#### 3. JSON Parsing Errors
```javascript
try {
  const data = await response.json();
  return data;
} catch (error) {
  console.error('Failed to parse JSON:', await response.text());
  return { error: 'Invalid JSON response from API' };
}
```

---

## Authentication Problems

### API Key Not Found

**Symptoms:**
- "Unauthorized" or 401 errors
- "API key missing" errors

**Solutions:**

1. Check `.env` file exists and is loaded:
```javascript
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

// Debug: log if key is loaded (remove in production)
console.error('API Key loaded:', !!process.env.API_KEY);
```

2. Verify `.env` format:
```bash
# Correct
API_KEY=sk_test_1234567890
DATABASE_URL=postgresql://localhost/db

# Incorrect (no quotes needed)
API_KEY="sk_test_1234567890"  # Remove quotes
```

3. Check Docker environment variable passing:
```bash
# Pass .env file to Docker
docker run -i --rm --env-file=.env my-mcp-server

# Or pass individually
docker run -i --rm -e API_KEY=$API_KEY my-mcp-server
```

4. Claude Desktop environment variables:
```json
{
  "mcpServers": {
    "my-server": {
      "command": "node",
      "args": ["/path/to/mcpServer.js"],
      "env": {
        "API_KEY": "your_key_here"
      }
    }
  }
}
```

### OAuth Token Expired

**Symptoms:**
- 401 errors after some time
- "Token expired" messages

**Solution:**

Implement token refresh logic:

```javascript
let cachedToken = null;
let tokenExpiry = null;

async function getValidToken() {
  // Check if token is still valid
  if (cachedToken && tokenExpiry && Date.now() < tokenExpiry) {
    return cachedToken;
  }

  // Request new token
  const response = await fetch(tokenUrl, {
    method: 'POST',
    body: JSON.stringify({
      client_id: process.env.CLIENT_ID,
      client_secret: process.env.CLIENT_SECRET,
      grant_type: 'client_credentials'
    })
  });

  const data = await response.json();
  cachedToken = data.access_token;

  // Set expiry with 5-minute buffer
  tokenExpiry = Date.now() + (data.expires_in - 300) * 1000;

  return cachedToken;
}
```

---

## Performance Issues

### Tool Takes Too Long to Execute

**Solutions:**

1. Add timeout to prevent hanging:
```javascript
async function executeWithTimeout(fn, timeoutMs = 30000) {
  return Promise.race([
    fn(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), timeoutMs)
    )
  ]);
}

// Usage
const result = await executeWithTimeout(
  () => tool.function(args),
  10000  // 10 second timeout
);
```

2. Implement caching for expensive operations:
```javascript
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;  // 5 minutes

async function cachedFetch(key, fetchFn) {
  const cached = cache.get(key);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  const data = await fetchFn();
  cache.set(key, { data, timestamp: Date.now() });

  return data;
}
```

3. Use streaming for large responses:
```javascript
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const stream = await getLargeDataStream();

  return {
    content: [{
      type: "text",
      text: "Processing large dataset..."
    }],
    isStreaming: true
  };
});
```

### Memory Leaks

**Symptoms:**
- Server process memory grows over time
- Eventually crashes with "Out of memory" error

**Solutions:**

1. Clear caches periodically:
```javascript
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of cache.entries()) {
    if (now - value.timestamp > CACHE_TTL) {
      cache.delete(key);
    }
  }
}, 60000);  // Clean every minute
```

2. Limit cache size:
```javascript
class LRUCache {
  constructor(maxSize = 100) {
    this.maxSize = maxSize;
    this.cache = new Map();
  }

  set(key, value) {
    if (this.cache.size >= this.maxSize) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
    this.cache.set(key, value);
  }
}
```

3. Use streaming for file operations:
```javascript
import { createReadStream } from 'fs';

async function processLargeFile(filePath) {
  const stream = createReadStream(filePath);

  for await (const chunk of stream) {
    // Process chunk by chunk
    processChunk(chunk);
  }
}
```

---

## Development Issues

### `fetch` is not defined

**Cause:** Node.js version < 18

**Solutions:**

1. Upgrade Node.js:
```bash
nvm install 18
nvm use 18
```

2. Or use `node-fetch`:
```bash
npm install node-fetch
```

```javascript
import fetch from 'node-fetch';
```

### ES Module Errors

**Symptoms:**
- "Cannot use import statement outside a module"
- "require() of ES modules is not supported"

**Solutions:**

1. Add to `package.json`:
```json
{
  "type": "module"
}
```

2. Use `.mjs` extension:
```bash
mv mcpServer.js mcpServer.mjs
```

3. Update imports:
```javascript
// Correct for ES modules
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
```

### Dynamic Import Issues

**Error:** "Cannot find module"

**Solution:**

Use proper paths with dynamic imports:

```javascript
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Construct proper file URLs for dynamic imports
const toolPath = path.join(__dirname, 'tools', 'my-tool.js');
const toolUrl = new URL(`file://${toolPath}`);
const module = await import(toolUrl.href);
```

---

## Debugging Techniques

### Enable Verbose Logging

```javascript
const DEBUG = process.env.DEBUG === 'true';

function debug(...args) {
  if (DEBUG) {
    console.error('[DEBUG]', ...args);
  }
}

// Usage
debug('Tool called:', toolName, 'with args:', args);
```

Run with:
```bash
DEBUG=true node mcpServer.js
```

### Log All Requests

```javascript
server.setRequestHandler(ListToolsRequestSchema, async (request) => {
  console.error('[ListTools] Request received');
  const tools = await discoverTools();
  console.error('[ListTools] Returning', tools.length, 'tools');
  return { tools };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  console.error('[CallTool] Tool:', request.params.name);
  console.error('[CallTool] Args:', JSON.stringify(request.params.arguments));

  try {
    const result = await executeTool(request);
    console.error('[CallTool] Success');
    return result;
  } catch (error) {
    console.error('[CallTool] Error:', error.message);
    throw error;
  }
});
```

### Test Tools in Isolation

Create a test script:

```javascript
// test-tool.js
import { apiTool } from './tools/my-tool.js';

async function testTool() {
  console.log('Testing tool:', apiTool.definition.function.name);

  const testArgs = {
    param1: 'test value',
    param2: 'another value'
  };

  try {
    const result = await apiTool.function(testArgs);
    console.log('Result:', JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
}

testTool();
```

```bash
node test-tool.js
```

### Monitor with PM2

```bash
# Start with PM2
pm2 start mcpServer.js --name mcp-server

# View logs in real-time
pm2 logs mcp-server

# Monitor resources
pm2 monit

# View error logs only
pm2 logs mcp-server --err
```

### Network Debugging

```bash
# Test API endpoints
curl -X POST https://api.example.com/endpoint \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"param": "value"}' \
  -v  # Verbose mode shows all details

# Check DNS resolution
nslookup api.example.com

# Test connectivity
ping api.example.com

# Check SSL certificates
openssl s_client -connect api.example.com:443
```

---

## Common Error Messages

### "ECONNREFUSED"
- **Meaning:** Cannot connect to the specified host/port
- **Fix:** Check if the service is running, verify host/port, check firewall

### "ETIMEDOUT"
- **Meaning:** Request took too long
- **Fix:** Increase timeout, check network, verify endpoint is responsive

### "ENOTFOUND"
- **Meaning:** DNS lookup failed
- **Fix:** Check hostname spelling, verify DNS settings, check internet connection

### "CERT_HAS_EXPIRED"
- **Meaning:** SSL certificate expired
- **Fix:** Update certificates, or temporarily disable SSL verification (development only)

### "ERR_MODULE_NOT_FOUND"
- **Meaning:** Import path is incorrect
- **Fix:** Verify file paths, check relative paths, ensure file extensions

---

## Getting Help

When asking for help, include:

1. **MCP Server logs:** Error messages and stack traces
2. **Configuration:** Your `claude_desktop_config.json` (redact secrets)
3. **Environment:** Node version, OS, package versions
4. **Steps to reproduce:** What you did before the error
5. **Expected vs actual behavior:** What should happen vs what happens

**Resources:**
- [MCP GitHub Discussions](https://github.com/anthropics/anthropic-sdk-python/discussions)
- [Postman MCP Discord](https://discord.gg/PQAWcPkprM) - `#mcp-lab` channel
- [Claude Discord](https://discord.gg/claude)

---

## Preventive Measures

1. **Always validate inputs**
2. **Use timeouts on all external calls**
3. **Implement proper error handling**
4. **Log important events**
5. **Test tools independently before integration**
6. **Monitor server health in production**
7. **Keep dependencies updated**
8. **Document your tools clearly**

Happy debugging! 🐛
