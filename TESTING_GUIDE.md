# MCP Server Testing Guide

Comprehensive guide to testing MCP servers at all levels.

## Table of Contents
- [Unit Testing](#unit-testing)
- [Integration Testing](#integration-testing)
- [End-to-End Testing](#end-to-end-testing)
- [Load Testing](#load-testing)
- [Security Testing](#security-testing)
- [Testing Tools](#testing-tools)
- [CI/CD Integration](#cicd-integration)

---

## Unit Testing

### Testing Individual Tools

```javascript
// test/tools/example-tool.test.js
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { apiTool } from '../../tools/example-tool.js';

describe('Example Tool', () => {
  beforeEach(() => {
    // Setup
  });

  afterEach(() => {
    // Cleanup
  });

  it('should execute successfully with valid input', async () => {
    const args = {
      param1: 'test value',
      param2: 'another value'
    };

    const result = await apiTool.function(args);

    assert.strictEqual(result.status, 'success');
    assert.ok(result.data);
  });

  it('should throw error with invalid input', async () => {
    const args = {
      param1: ''  // Invalid empty string
    };

    await assert.rejects(
      async () => {
        await apiTool.function(args);
      },
      {
        name: 'Error',
        message: /Invalid input/
      }
    );
  });

  it('should handle API errors gracefully', async () => {
    // Mock API to return error
    const args = {
      param1: 'trigger-error'
    };

    const result = await apiTool.function(args);

    assert.strictEqual(result.error, true);
    assert.ok(result.message);
  });
});
```

### Mocking External Dependencies

```javascript
// test/mocks/fetch.mock.js
export class FetchMock {
  constructor() {
    this.responses = new Map();
    this.calls = [];
  }

  mockResponse(url, response) {
    this.responses.set(url, response);
  }

  async fetch(url, options) {
    this.calls.push({ url, options });

    const mockResponse = this.responses.get(url);

    if (!mockResponse) {
      throw new Error(`No mock response for ${url}`);
    }

    return {
      ok: mockResponse.ok !== false,
      status: mockResponse.status || 200,
      json: async () => mockResponse.data,
      text: async () => JSON.stringify(mockResponse.data)
    };
  }

  getCalls() {
    return this.calls;
  }

  reset() {
    this.responses.clear();
    this.calls = [];
  }
}

// Usage in tests
import { FetchMock } from './mocks/fetch.mock.js';

describe('API Tool with Mocks', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = new FetchMock();
    global.fetch = fetchMock.fetch.bind(fetchMock);
  });

  afterEach(() => {
    fetchMock.reset();
  });

  it('should call external API with correct parameters', async () => {
    fetchMock.mockResponse('https://api.example.com/data', {
      data: { id: 1, name: 'Test' }
    });

    const result = await apiTool.function({ id: 1 });

    const calls = fetchMock.getCalls();
    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].url, 'https://api.example.com/data');
    assert.strictEqual(result.name, 'Test');
  });
});
```

### Testing Tool Schema Validation

```javascript
import Ajv from 'ajv';

describe('Tool Schema Validation', () => {
  const ajv = new Ajv();

  it('should have valid JSON schema', () => {
    const schema = apiTool.definition.function.parameters;
    const validate = ajv.compile(schema);

    assert.ok(validate, 'Schema should compile without errors');
  });

  it('should validate correct input', () => {
    const schema = apiTool.definition.function.parameters;
    const validate = ajv.compile(schema);

    const validInput = {
      param1: 'value1',
      param2: 'value2'
    };

    const isValid = validate(validInput);
    assert.ok(isValid, `Validation should pass: ${ajv.errorsText(validate.errors)}`);
  });

  it('should reject missing required parameters', () => {
    const schema = apiTool.definition.function.parameters;
    const validate = ajv.compile(schema);

    const invalidInput = {
      param2: 'value2'
      // Missing required param1
    };

    const isValid = validate(invalidInput);
    assert.strictEqual(isValid, false);
    assert.ok(validate.errors.length > 0);
  });
});
```

---

## Integration Testing

### Testing MCP Server Endpoints

```javascript
// test/integration/server.test.js
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

describe('MCP Server Integration', () => {
  let server;
  let client;
  let transport;

  before(async () => {
    // Start server
    server = spawn('node', ['mcpServer.js']);

    // Create client
    client = new Client({
      name: 'test-client',
      version: '1.0.0'
    });

    transport = new StdioClientTransport({
      command: 'node',
      args: ['mcpServer.js']
    });

    await client.connect(transport);
  });

  after(async () => {
    await client.close();
    server.kill();
  });

  it('should list available tools', async () => {
    const response = await client.listTools();

    assert.ok(response.tools);
    assert.ok(response.tools.length > 0);

    const toolNames = response.tools.map(t => t.name);
    assert.ok(toolNames.includes('example_tool'));
  });

  it('should execute tool successfully', async () => {
    const response = await client.callTool({
      name: 'example_tool',
      arguments: {
        param1: 'test'
      }
    });

    assert.ok(response.content);
    assert.strictEqual(response.content[0].type, 'text');

    const result = JSON.parse(response.content[0].text);
    assert.ok(result);
  });

  it('should handle unknown tool error', async () => {
    await assert.rejects(
      async () => {
        await client.callTool({
          name: 'nonexistent_tool',
          arguments: {}
        });
      },
      {
        code: -32601  // Method not found
      }
    );
  });
});
```

### Testing Database Integration

```javascript
import { DatabaseManager } from '../../lib/database.js';

describe('Database Integration', () => {
  let db;

  before(async () => {
    db = new DatabaseManager(process.env.TEST_DATABASE_URL);
    await db.query('CREATE TABLE IF NOT EXISTS test_users (id SERIAL PRIMARY KEY, email TEXT)');
  });

  after(async () => {
    await db.query('DROP TABLE IF EXISTS test_users');
    await db.close();
  });

  it('should insert and retrieve data', async () => {
    const email = 'test@example.com';

    const insertResult = await db.query(
      'INSERT INTO test_users (email) VALUES ($1) RETURNING *',
      [email]
    );

    assert.strictEqual(insertResult.rows[0].email, email);

    const selectResult = await db.query(
      'SELECT * FROM test_users WHERE email = $1',
      [email]
    );

    assert.strictEqual(selectResult.rows[0].email, email);
  });

  it('should handle transactions correctly', async () => {
    const email = 'transaction@example.com';

    await db.transaction(async (client) => {
      await client.query(
        'INSERT INTO test_users (email) VALUES ($1)',
        [email]
      );

      const result = await client.query(
        'SELECT * FROM test_users WHERE email = $1',
        [email]
      );

      assert.strictEqual(result.rows.length, 1);
    });

    // Verify data was committed
    const result = await db.query(
      'SELECT * FROM test_users WHERE email = $1',
      [email]
    );

    assert.strictEqual(result.rows.length, 1);
  });
});
```

---

## End-to-End Testing

### Testing with Real Claude Desktop

```javascript
// e2e/claude-desktop.test.js
import { exec } from 'child_process';
import { promisify } from 'util';
import { writeFile, readFile } from 'fs/promises';
import path from 'path';
import os from 'os';

const execAsync = promisify(exec);

describe('Claude Desktop E2E', () => {
  let originalConfig;
  const configPath = path.join(
    os.homedir(),
    'Library/Application Support/Claude/claude_desktop_config.json'
  );

  before(async () => {
    // Backup original config
    originalConfig = await readFile(configPath, 'utf8');

    // Update config with test server
    const config = JSON.parse(originalConfig);
    config.mcpServers['test-server'] = {
      command: 'node',
      args: [path.resolve('./mcpServer.js')]
    };

    await writeFile(configPath, JSON.stringify(config, null, 2));

    // Restart Claude Desktop
    await execAsync('killall Claude');
    await new Promise(resolve => setTimeout(resolve, 2000));
    await execAsync('open -a Claude');
    await new Promise(resolve => setTimeout(resolve, 5000));
  });

  after(async () => {
    // Restore original config
    await writeFile(configPath, originalConfig);

    // Restart Claude Desktop
    await execAsync('killall Claude');
    await execAsync('open -a Claude');
  });

  it('should be visible in Claude Desktop', async () => {
    // This would require UI automation or API access
    // Placeholder for actual implementation
    assert.ok(true, 'Manual verification: Check if test-server appears in Claude Desktop');
  });
});
```

### Testing SSE Server

```javascript
import { EventSource } from 'eventsource';
import fetch from 'node-fetch';

describe('SSE Server E2E', () => {
  const serverUrl = 'http://localhost:3001';
  let eventSource;

  before(async () => {
    // Start SSE server
    // Assume server is already running
  });

  after(async () => {
    if (eventSource) {
      eventSource.close();
    }
  });

  it('should establish SSE connection', (done) => {
    eventSource = new EventSource(`${serverUrl}/sse`);

    eventSource.onopen = () => {
      assert.ok(true, 'SSE connection established');
      done();
    };

    eventSource.onerror = (error) => {
      done(error);
    };
  });

  it('should handle tool execution via SSE', async () => {
    const sessionId = 'test-session-123';

    const response = await fetch(`${serverUrl}/messages?sessionId=${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        params: {
          name: 'example_tool',
          arguments: { param1: 'test' }
        },
        id: 1
      })
    });

    assert.strictEqual(response.ok, true);
    const result = await response.json();
    assert.ok(result.result);
  });
});
```

---

## Load Testing

### Using Artillery

```yaml
# artillery-config.yml
config:
  target: "http://localhost:3001"
  phases:
    - duration: 60
      arrivalRate: 10
      name: "Warm up"
    - duration: 120
      arrivalRate: 50
      name: "Sustained load"
    - duration: 60
      arrivalRate: 100
      name: "Peak load"

scenarios:
  - name: "List tools"
    flow:
      - post:
          url: "/messages?sessionId={{ $randomString() }}"
          json:
            jsonrpc: "2.0"
            method: "tools/list"
            id: 1

  - name: "Execute tool"
    flow:
      - post:
          url: "/messages?sessionId={{ $randomString() }}"
          json:
            jsonrpc: "2.0"
            method: "tools/call"
            params:
              name: "example_tool"
              arguments:
                param1: "test"
            id: 1
```

```bash
# Run load test
artillery run artillery-config.yml

# Generate report
artillery run --output report.json artillery-config.yml
artillery report report.json
```

### Custom Load Testing Script

```javascript
// load-test.js
import { performance } from 'perf_hooks';

class LoadTester {
  constructor(targetFunction, options = {}) {
    this.targetFunction = targetFunction;
    this.concurrency = options.concurrency || 10;
    this.duration = options.duration || 60000; // 1 minute
    this.results = [];
  }

  async run() {
    const startTime = Date.now();
    const workers = [];

    console.log(`Starting load test: ${this.concurrency} concurrent requests for ${this.duration}ms`);

    for (let i = 0; i < this.concurrency; i++) {
      workers.push(this.worker(startTime + this.duration));
    }

    await Promise.all(workers);

    return this.getStats();
  }

  async worker(endTime) {
    while (Date.now() < endTime) {
      const start = performance.now();
      try {
        await this.targetFunction();
        const duration = performance.now() - start;
        this.results.push({ success: true, duration });
      } catch (error) {
        const duration = performance.now() - start;
        this.results.push({ success: false, duration, error: error.message });
      }
    }
  }

  getStats() {
    const successful = this.results.filter(r => r.success);
    const failed = this.results.filter(r => !r.success);
    const durations = successful.map(r => r.duration);

    return {
      total: this.results.length,
      successful: successful.length,
      failed: failed.length,
      successRate: (successful.length / this.results.length) * 100,
      avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      minDuration: Math.min(...durations),
      maxDuration: Math.max(...durations),
      p95Duration: this.percentile(durations, 95),
      p99Duration: this.percentile(durations, 99)
    };
  }

  percentile(arr, p) {
    const sorted = arr.sort((a, b) => a - b);
    const index = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[index];
  }
}

// Usage
const tester = new LoadTester(
  async () => {
    await fetch('http://localhost:3001/tools/call', {
      method: 'POST',
      body: JSON.stringify({
        name: 'example_tool',
        arguments: { param1: 'test' }
      })
    });
  },
  {
    concurrency: 50,
    duration: 30000
  }
);

const stats = await tester.run();
console.log('Load test results:', stats);
```

---

## Security Testing

### Input Validation Testing

```javascript
describe('Security - Input Validation', () => {
  const maliciousInputs = [
    // SQL Injection
    "'; DROP TABLE users; --",
    "' OR '1'='1",

    // XSS
    "<script>alert('xss')</script>",
    "javascript:alert('xss')",

    // Path Traversal
    "../../../etc/passwd",
    "..\\..\\..\\windows\\system32",

    // Command Injection
    "; cat /etc/passwd",
    "| whoami",

    // NoSQL Injection
    { "$gt": "" },
    { "$ne": null }
  ];

  maliciousInputs.forEach(input => {
    it(`should reject malicious input: ${JSON.stringify(input)}`, async () => {
      await assert.rejects(
        async () => {
          await apiTool.function({ param1: input });
        },
        /Invalid input|Validation error/
      );
    });
  });
});
```

### Authentication Testing

```javascript
describe('Security - Authentication', () => {
  it('should reject requests without API key', async () => {
    delete process.env.API_KEY;

    await assert.rejects(
      async () => {
        await apiTool.function({ param1: 'test' });
      },
      /unauthorized|authentication/i
    );
  });

  it('should reject requests with invalid API key', async () => {
    process.env.API_KEY = 'invalid-key';

    await assert.rejects(
      async () => {
        await apiTool.function({ param1: 'test' });
      },
      /unauthorized|invalid/i
    );
  });
});
```

---

## Testing Tools

### Recommended Testing Stack

```json
{
  "devDependencies": {
    "@modelcontextprotocol/sdk": "^1.9.0",
    "ajv": "^8.12.0",
    "artillery": "^2.0.0",
    "c8": "^8.0.0",
    "eventsource": "^2.0.2",
    "node-fetch": "^3.3.0"
  },
  "scripts": {
    "test": "node --test",
    "test:unit": "node --test test/unit/**/*.test.js",
    "test:integration": "node --test test/integration/**/*.test.js",
    "test:e2e": "node --test test/e2e/**/*.test.js",
    "test:coverage": "c8 npm test",
    "test:load": "artillery run artillery-config.yml",
    "test:watch": "node --test --watch"
  }
}
```

### Coverage Configuration

```javascript
// .c8rc.json
{
  "all": true,
  "include": [
    "lib/**/*.js",
    "tools/**/*.js",
    "mcpServer.js"
  ],
  "exclude": [
    "test/**",
    "**/*.test.js"
  ],
  "reporter": ["text", "lcov", "html"],
  "check-coverage": true,
  "lines": 80,
  "functions": 80,
  "branches": 75,
  "statements": 80
}
```

---

## CI/CD Integration

### GitHub Actions

```yaml
# .github/workflows/test.yml
name: Test

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    strategy:
      matrix:
        node-version: [18.x, 20.x, 22.x]

    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432

    steps:
      - uses: actions/checkout@v3

      - name: Use Node.js ${{ matrix.node-version }}
        uses: actions/setup-node@v3
        with:
          node-version: ${{ matrix.node-version }}

      - name: Install dependencies
        run: npm ci

      - name: Run linter
        run: npm run lint

      - name: Run unit tests
        run: npm run test:unit

      - name: Run integration tests
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test
        run: npm run test:integration

      - name: Generate coverage
        run: npm run test:coverage

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info

  load-test:
    runs-on: ubuntu-latest
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'

    steps:
      - uses: actions/checkout@v3

      - name: Use Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20.x'

      - name: Install dependencies
        run: npm ci

      - name: Start server
        run: npm start &

      - name: Wait for server
        run: npx wait-on http://localhost:3001

      - name: Run load tests
        run: npm run test:load
```

---

## Testing Checklist

Before deploying:

- [ ] All unit tests pass
- [ ] Integration tests pass
- [ ] Code coverage > 80%
- [ ] Security tests pass
- [ ] Load tests meet performance requirements
- [ ] E2E tests verified manually
- [ ] Error handling tested
- [ ] Edge cases covered
- [ ] Documentation updated

---

## Resources

- [Node.js Test Runner](https://nodejs.org/api/test.html)
- [Artillery Load Testing](https://www.artillery.io/)
- [Ajv JSON Schema Validator](https://ajv.js.org/)

Happy testing! 🧪
