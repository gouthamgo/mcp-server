# Advanced MCP Server Patterns

Advanced patterns, architectures, and techniques for building production-grade MCP servers.

## Table of Contents
- [Multi-Tool Orchestration](#multi-tool-orchestration)
- [State Management](#state-management)
- [Caching Strategies](#caching-strategies)
- [Streaming Responses](#streaming-responses)
- [Plugin Architecture](#plugin-architecture)
- [Database Integration](#database-integration)
- [Event-Driven Architecture](#event-driven-architecture)
- [Advanced Error Recovery](#advanced-error-recovery)

---

## Multi-Tool Orchestration

### Pattern: Tool Chaining

Allow one tool to call another for complex workflows:

```javascript
class ToolOrchestrator {
  constructor(tools) {
    this.tools = new Map(tools.map(t => [t.definition.function.name, t]));
  }

  async executeTool(name, args) {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool not found: ${name}`);
    }
    return await tool.function(args);
  }

  async executeWorkflow(steps) {
    const results = [];

    for (const step of steps) {
      const { tool, args, dependsOn } = step;

      // Resolve dependencies
      const resolvedArgs = { ...args };
      if (dependsOn) {
        for (const [key, ref] of Object.entries(dependsOn)) {
          resolvedArgs[key] = this.resolveReference(ref, results);
        }
      }

      const result = await this.executeTool(tool, resolvedArgs);
      results.push({ tool, result });
    }

    return results;
  }

  resolveReference(ref, results) {
    // ref format: "step[0].result.data.token"
    const [stepRef, ...path] = ref.split('.');
    const stepIndex = parseInt(stepRef.match(/\d+/)[0]);
    const stepResult = results[stepIndex].result;

    return path.reduce((obj, key) => obj[key], stepResult);
  }
}

// Usage
const workflow = [
  {
    tool: 'request_sfmc_token',
    args: {
      et_subdomain: 'example',
      et_clientId: process.env.CLIENT_ID,
      et_clientSecret: process.env.CLIENT_SECRET,
      et_mid: '12345'
    }
  },
  {
    tool: 'get_user_info',
    args: {},
    dependsOn: {
      accessToken: 'step[0].result.access_token'
    }
  }
];

const orchestrator = new ToolOrchestrator(tools);
const results = await orchestrator.executeWorkflow(workflow);
```

### Pattern: Parallel Execution

Execute multiple independent tools concurrently:

```javascript
class ParallelExecutor {
  constructor(maxConcurrency = 5) {
    this.maxConcurrency = maxConcurrency;
  }

  async executeParallel(tasks) {
    const results = [];
    const executing = [];

    for (const task of tasks) {
      const promise = this.executeTask(task).then(result => {
        executing.splice(executing.indexOf(promise), 1);
        return result;
      });

      results.push(promise);
      executing.push(promise);

      if (executing.length >= this.maxConcurrency) {
        await Promise.race(executing);
      }
    }

    return await Promise.all(results);
  }

  async executeTask(task) {
    try {
      return {
        status: 'success',
        result: await task.execute()
      };
    } catch (error) {
      return {
        status: 'error',
        error: error.message
      };
    }
  }
}

// Usage
const executor = new ParallelExecutor(3);

const tasks = [
  { execute: () => fetchUserData('user1') },
  { execute: () => fetchUserData('user2') },
  { execute: () => fetchUserData('user3') }
];

const results = await executor.executeParallel(tasks);
```

---

## State Management

### Pattern: Session State

Maintain state across multiple tool calls:

```javascript
class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.sessionTimeout = 30 * 60 * 1000; // 30 minutes
  }

  createSession(sessionId) {
    const session = {
      id: sessionId,
      data: {},
      createdAt: Date.now(),
      lastAccessedAt: Date.now()
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  getSession(sessionId) {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return this.createSession(sessionId);
    }

    // Check timeout
    if (Date.now() - session.lastAccessedAt > this.sessionTimeout) {
      this.sessions.delete(sessionId);
      return this.createSession(sessionId);
    }

    session.lastAccessedAt = Date.now();
    return session;
  }

  updateSession(sessionId, data) {
    const session = this.getSession(sessionId);
    session.data = { ...session.data, ...data };
    session.lastAccessedAt = Date.now();
  }

  deleteSession(sessionId) {
    this.sessions.delete(sessionId);
  }

  // Cleanup old sessions
  cleanup() {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.lastAccessedAt > this.sessionTimeout) {
        this.sessions.delete(id);
      }
    }
  }
}

const sessionManager = new SessionManager();

// Cleanup every 5 minutes
setInterval(() => sessionManager.cleanup(), 5 * 60 * 1000);

// Use in tools
const executeFunction = async (args, context) => {
  const session = sessionManager.getSession(context.sessionId);

  // Access session data
  const cachedToken = session.data.accessToken;

  if (!cachedToken || isTokenExpired(cachedToken)) {
    const newToken = await refreshToken();
    sessionManager.updateSession(context.sessionId, {
      accessToken: newToken
    });
  }

  // Use token for API call
  return await makeApiCall(session.data.accessToken, args);
};
```

### Pattern: Persistent State

Store state in a database:

```javascript
import { MongoClient } from 'mongodb';

class PersistentStateManager {
  constructor(mongoUrl) {
    this.client = new MongoClient(mongoUrl);
    this.db = null;
  }

  async connect() {
    await this.client.connect();
    this.db = this.client.db('mcp_state');
  }

  async setState(key, value, ttl = null) {
    const doc = {
      key,
      value,
      updatedAt: new Date(),
      expiresAt: ttl ? new Date(Date.now() + ttl) : null
    };

    await this.db.collection('state').updateOne(
      { key },
      { $set: doc },
      { upsert: true }
    );
  }

  async getState(key) {
    const doc = await this.db.collection('state').findOne({ key });

    if (!doc) {
      return null;
    }

    // Check expiration
    if (doc.expiresAt && doc.expiresAt < new Date()) {
      await this.deleteState(key);
      return null;
    }

    return doc.value;
  }

  async deleteState(key) {
    await this.db.collection('state').deleteOne({ key });
  }

  async cleanup() {
    await this.db.collection('state').deleteMany({
      expiresAt: { $lt: new Date() }
    });
  }
}

// Usage
const stateManager = new PersistentStateManager(process.env.MONGO_URL);
await stateManager.connect();

// Store state
await stateManager.setState('user:123:token', tokenData, 3600000);

// Retrieve state
const token = await stateManager.getState('user:123:token');
```

---

## Caching Strategies

### Pattern: Multi-Level Cache

Implement memory + Redis caching:

```javascript
import { createClient } from 'redis';

class MultiLevelCache {
  constructor() {
    this.memoryCache = new Map();
    this.redisClient = createClient({
      url: process.env.REDIS_URL
    });
    this.redisClient.connect();
  }

  async get(key) {
    // Try memory cache first
    if (this.memoryCache.has(key)) {
      const cached = this.memoryCache.get(key);
      if (Date.now() < cached.expiresAt) {
        return cached.value;
      }
      this.memoryCache.delete(key);
    }

    // Try Redis
    const redisValue = await this.redisClient.get(key);
    if (redisValue) {
      const data = JSON.parse(redisValue);
      // Store in memory cache
      this.memoryCache.set(key, {
        value: data,
        expiresAt: Date.now() + 60000 // 1 minute memory TTL
      });
      return data;
    }

    return null;
  }

  async set(key, value, ttl = 3600) {
    const data = value;

    // Store in memory
    this.memoryCache.set(key, {
      value: data,
      expiresAt: Date.now() + Math.min(ttl * 1000, 60000)
    });

    // Store in Redis
    await this.redisClient.setEx(key, ttl, JSON.stringify(data));
  }

  async delete(key) {
    this.memoryCache.delete(key);
    await this.redisClient.del(key);
  }

  async clear() {
    this.memoryCache.clear();
    await this.redisClient.flushDb();
  }
}

const cache = new MultiLevelCache();

// Use in tools
async function fetchData(id) {
  const cacheKey = `data:${id}`;

  // Try cache first
  const cached = await cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  // Fetch from API
  const data = await apiCall(id);

  // Store in cache
  await cache.set(cacheKey, data, 3600);

  return data;
}
```

### Pattern: Cache Invalidation

Implement smart cache invalidation:

```javascript
class CacheInvalidator {
  constructor(cache) {
    this.cache = cache;
    this.dependencies = new Map();
  }

  // Define dependencies
  setDependency(key, dependsOn) {
    if (!this.dependencies.has(key)) {
      this.dependencies.set(key, new Set());
    }
    dependsOn.forEach(dep => this.dependencies.get(key).add(dep));
  }

  // Invalidate key and all dependents
  async invalidate(key) {
    await this.cache.delete(key);

    // Find all keys that depend on this key
    for (const [cacheKey, deps] of this.dependencies.entries()) {
      if (deps.has(key)) {
        await this.invalidate(cacheKey);
      }
    }
  }

  // Invalidate by pattern
  async invalidatePattern(pattern) {
    const regex = new RegExp(pattern);

    // This requires getting all keys (Redis SCAN or memory cache iteration)
    const keys = await this.getAllKeys();

    for (const key of keys) {
      if (regex.test(key)) {
        await this.invalidate(key);
      }
    }
  }

  async getAllKeys() {
    // Implementation depends on cache backend
    return Array.from(this.cache.memoryCache.keys());
  }
}

// Usage
const invalidator = new CacheInvalidator(cache);

// Define dependencies
invalidator.setDependency('user:123:profile', ['user:123']);
invalidator.setDependency('user:123:posts', ['user:123']);

// When user is updated, invalidate all related caches
await invalidator.invalidate('user:123');

// Or invalidate by pattern
await invalidator.invalidatePattern('^user:123:');
```

---

## Streaming Responses

### Pattern: Server-Sent Events for Long Operations

```javascript
class StreamingExecutor {
  async executeWithProgress(tool, args, onProgress) {
    const steps = tool.getSteps(args);
    const totalSteps = steps.length;

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];

      onProgress({
        progress: (i / totalSteps) * 100,
        status: `Executing step ${i + 1}/${totalSteps}: ${step.name}`,
        currentStep: i + 1,
        totalSteps
      });

      await step.execute();
    }

    onProgress({
      progress: 100,
      status: 'Complete',
      currentStep: totalSteps,
      totalSteps
    });
  }
}

// SSE endpoint for streaming
app.get('/tools/:toolName/stream', async (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive'
  });

  const executor = new StreamingExecutor();

  await executor.executeWithProgress(
    tool,
    req.body,
    (progress) => {
      res.write(`data: ${JSON.stringify(progress)}\n\n`);
    }
  );

  res.write('data: [DONE]\n\n');
  res.end();
});
```

### Pattern: Chunked Processing

Process large datasets in chunks:

```javascript
async function* processInChunks(data, chunkSize = 100) {
  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, i + chunkSize);
    const processed = await processChunk(chunk);
    yield {
      progress: ((i + chunkSize) / data.length) * 100,
      data: processed
    };
  }
}

// Usage in tool
const executeFunction = async (args) => {
  const largeDataset = await fetchLargeDataset(args.query);
  const results = [];

  for await (const chunk of processInChunks(largeDataset)) {
    console.error(`Processing: ${chunk.progress.toFixed(2)}%`);
    results.push(...chunk.data);
  }

  return results;
};
```

---

## Plugin Architecture

### Pattern: Dynamic Tool Loading

Create a plugin system for extensibility:

```javascript
import { promises as fs } from 'fs';
import path from 'path';

class PluginManager {
  constructor(pluginDir) {
    this.pluginDir = pluginDir;
    this.plugins = new Map();
  }

  async loadPlugins() {
    const files = await fs.readdir(this.pluginDir);

    for (const file of files) {
      if (!file.endsWith('.js')) continue;

      const pluginPath = path.join(this.pluginDir, file);
      try {
        const plugin = await import(`file://${pluginPath}`);

        if (plugin.default && plugin.default.initialize) {
          const instance = await plugin.default.initialize();
          this.plugins.set(instance.name, instance);
          console.log(`Loaded plugin: ${instance.name}`);
        }
      } catch (error) {
        console.error(`Failed to load plugin ${file}:`, error);
      }
    }
  }

  getPlugin(name) {
    return this.plugins.get(name);
  }

  getAllPlugins() {
    return Array.from(this.plugins.values());
  }

  async unloadPlugin(name) {
    const plugin = this.plugins.get(name);
    if (plugin && plugin.cleanup) {
      await plugin.cleanup();
    }
    this.plugins.delete(name);
  }
}

// Plugin structure
// plugins/example-plugin.js
export default {
  async initialize() {
    return {
      name: 'example-plugin',
      version: '1.0.0',

      tools: [
        {
          name: 'plugin_tool',
          description: 'A tool provided by the plugin',
          inputSchema: {
            type: 'object',
            properties: {
              input: { type: 'string' }
            }
          },
          execute: async (args) => {
            return { result: args.input };
          }
        }
      ],

      async cleanup() {
        // Cleanup resources
      }
    };
  }
};

// Usage
const pluginManager = new PluginManager('./plugins');
await pluginManager.loadPlugins();

// Get tools from all plugins
const allTools = pluginManager
  .getAllPlugins()
  .flatMap(plugin => plugin.tools);
```

---

## Database Integration

### Pattern: Connection Pooling

Efficient database connections:

```javascript
import pg from 'pg';
const { Pool } = pg;

class DatabaseManager {
  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    this.pool.on('error', (err) => {
      console.error('Unexpected pool error:', err);
    });
  }

  async query(text, params) {
    const start = Date.now();
    try {
      const res = await this.pool.query(text, params);
      const duration = Date.now() - start;
      console.log('Executed query', { text, duration, rows: res.rowCount });
      return res;
    } catch (error) {
      console.error('Query error:', error);
      throw error;
    }
  }

  async transaction(callback) {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.pool.end();
  }
}

const db = new DatabaseManager();

// Usage in tool
const executeFunction = async (args) => {
  return await db.transaction(async (client) => {
    const user = await client.query(
      'INSERT INTO users (email) VALUES ($1) RETURNING *',
      [args.email]
    );

    await client.query(
      'INSERT INTO audit_log (user_id, action) VALUES ($1, $2)',
      [user.rows[0].id, 'user_created']
    );

    return user.rows[0];
  });
};
```

### Pattern: Query Builder

Type-safe query construction:

```javascript
class QueryBuilder {
  constructor(table) {
    this.table = table;
    this.whereClause = [];
    this.params = [];
    this.selectFields = ['*'];
  }

  select(...fields) {
    this.selectFields = fields;
    return this;
  }

  where(field, operator, value) {
    this.whereClause.push({
      field,
      operator,
      value
    });
    return this;
  }

  build() {
    const fields = this.selectFields.join(', ');
    let query = `SELECT ${fields} FROM ${this.table}`;

    if (this.whereClause.length > 0) {
      const conditions = this.whereClause.map((clause, index) => {
        this.params.push(clause.value);
        return `${clause.field} ${clause.operator} $${index + 1}`;
      });

      query += ' WHERE ' + conditions.join(' AND ');
    }

    return { query, params: this.params };
  }

  async execute(db) {
    const { query, params } = this.build();
    const result = await db.query(query, params);
    return result.rows;
  }
}

// Usage
const users = await new QueryBuilder('users')
  .select('id', 'email', 'name')
  .where('email', '=', 'user@example.com')
  .where('active', '=', true)
  .execute(db);
```

---

## Event-Driven Architecture

### Pattern: Event Bus

Decouple components with events:

```javascript
class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(handler);
  }

  off(event, handler) {
    if (!this.listeners.has(event)) return;

    const handlers = this.listeners.get(event);
    const index = handlers.indexOf(handler);
    if (index > -1) {
      handlers.splice(index, 1);
    }
  }

  async emit(event, data) {
    if (!this.listeners.has(event)) return;

    const handlers = this.listeners.get(event);
    const promises = handlers.map(handler =>
      Promise.resolve(handler(data))
    );

    await Promise.all(promises);
  }
}

const eventBus = new EventBus();

// Register listeners
eventBus.on('user:created', async (user) => {
  console.log('Sending welcome email to:', user.email);
  await sendEmail(user.email, 'Welcome!');
});

eventBus.on('user:created', async (user) => {
  console.log('Creating user profile for:', user.id);
  await createProfile(user.id);
});

// Emit events from tools
const executeFunction = async (args) => {
  const user = await createUser(args);
  await eventBus.emit('user:created', user);
  return user;
};
```

---

## Advanced Error Recovery

### Pattern: Circuit Breaker

Prevent cascading failures:

```javascript
class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 60000;
    this.state = 'CLOSED';
    this.failures = 0;
    this.nextAttempt = Date.now();
  }

  async execute(fn) {
    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttempt) {
        throw new Error('Circuit breaker is OPEN');
      }
      this.state = 'HALF_OPEN';
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  onSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  onFailure() {
    this.failures++;

    if (this.failures >= this.failureThreshold) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + this.resetTimeout;
    }
  }

  getState() {
    return {
      state: this.state,
      failures: this.failures,
      nextAttempt: new Date(this.nextAttempt).toISOString()
    };
  }
}

// Usage
const breaker = new CircuitBreaker({
  failureThreshold: 3,
  resetTimeout: 30000
});

async function callExternalApi(data) {
  return await breaker.execute(async () => {
    const response = await fetch('https://api.example.com', {
      method: 'POST',
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error('API error');
    }

    return response.json();
  });
}
```

### Pattern: Retry with Backoff

Implement exponential backoff:

```javascript
class RetryStrategy {
  async execute(fn, options = {}) {
    const {
      maxRetries = 3,
      initialDelay = 1000,
      maxDelay = 30000,
      factor = 2,
      onRetry = null
    } = options;

    let lastError;
    let delay = initialDelay;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;

        if (attempt === maxRetries) {
          break;
        }

        if (onRetry) {
          onRetry(attempt + 1, error, delay);
        }

        await this.sleep(delay);
        delay = Math.min(delay * factor, maxDelay);
      }
    }

    throw lastError;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

const retry = new RetryStrategy();

// Usage
const result = await retry.execute(
  () => fetch('https://api.example.com'),
  {
    maxRetries: 3,
    initialDelay: 1000,
    onRetry: (attempt, error, delay) => {
      console.log(`Retry attempt ${attempt} after ${delay}ms:`, error.message);
    }
  }
);
```

---

## Production Patterns Summary

| Pattern | Use Case | Complexity |
|---------|----------|------------|
| Tool Chaining | Multi-step workflows | Medium |
| Parallel Execution | Independent operations | Medium |
| Session State | Stateful conversations | Medium |
| Multi-Level Cache | Performance optimization | High |
| Streaming | Long-running operations | High |
| Plugin System | Extensibility | High |
| Connection Pooling | Database efficiency | Medium |
| Event Bus | Decoupled architecture | Medium |
| Circuit Breaker | Fault tolerance | Medium |
| Retry Strategy | Resilience | Low |

---

## Next Steps

1. Start with simple patterns (caching, retry)
2. Add state management as needed
3. Implement orchestration for complex workflows
4. Consider plugins for extensibility
5. Add circuit breakers for production reliability

These patterns can be combined to create robust, scalable MCP servers ready for production use! 🚀
