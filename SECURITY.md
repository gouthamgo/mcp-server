# MCP Server Security Best Practices

Security considerations and best practices for building and deploying MCP servers.

## Table of Contents
- [Authentication & Authorization](#authentication--authorization)
- [Input Validation](#input-validation)
- [Secrets Management](#secrets-management)
- [API Security](#api-security)
- [Network Security](#network-security)
- [Code Security](#code-security)
- [Deployment Security](#deployment-security)
- [Monitoring & Auditing](#monitoring--auditing)

---

## Authentication & Authorization

### 1. Secure API Key Storage

**❌ NEVER do this:**
```javascript
// Hardcoded credentials
const apiKey = "sk_test_1234567890";
const dbPassword = "mypassword123";
```

**✅ DO this:**
```javascript
// Use environment variables
import dotenv from 'dotenv';
dotenv.config();

const apiKey = process.env.API_KEY;
const dbPassword = process.env.DB_PASSWORD;

if (!apiKey) {
  throw new Error('API_KEY environment variable is required');
}
```

### 2. Secure .env Files

```bash
# Add to .gitignore
echo ".env" >> .gitignore
echo ".env.local" >> .gitignore
echo ".env.*.local" >> .gitignore

# Set proper permissions (Unix/Linux)
chmod 600 .env

# Verify it's not tracked
git ls-files | grep .env  # Should return nothing
```

**.env template:**
```bash
# .env.example - Commit this with empty values
API_KEY=
CLIENT_ID=
CLIENT_SECRET=
DATABASE_URL=
```

### 3. Token Management

**Implement secure token refresh:**

```javascript
class TokenManager {
  constructor() {
    this.token = null;
    this.tokenExpiry = null;
  }

  async getToken() {
    if (this.isTokenValid()) {
      return this.token;
    }
    return await this.refreshToken();
  }

  isTokenValid() {
    if (!this.token || !this.tokenExpiry) {
      return false;
    }
    // Add 5-minute buffer
    return Date.now() < (this.tokenExpiry - 300000);
  }

  async refreshToken() {
    const response = await fetch(process.env.TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.CLIENT_ID,
        client_secret: process.env.CLIENT_SECRET,
        grant_type: 'client_credentials'
      })
    });

    if (!response.ok) {
      throw new Error('Token refresh failed');
    }

    const data = await response.json();
    this.token = data.access_token;
    this.tokenExpiry = Date.now() + (data.expires_in * 1000);

    return this.token;
  }

  clearToken() {
    this.token = null;
    this.tokenExpiry = null;
  }
}

const tokenManager = new TokenManager();
```

### 4. OAuth 2.0 Best Practices

```javascript
// Use PKCE for enhanced security
import crypto from 'crypto';

function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier) {
  return crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');
}

async function initiateOAuth() {
  const verifier = generateCodeVerifier();
  const challenge = generateCodeChallenge(verifier);

  // Store verifier securely for later use
  sessionStorage.setItem('code_verifier', verifier);

  const authUrl = new URL(process.env.OAUTH_AUTHORIZE_URL);
  authUrl.searchParams.append('client_id', process.env.CLIENT_ID);
  authUrl.searchParams.append('code_challenge', challenge);
  authUrl.searchParams.append('code_challenge_method', 'S256');
  authUrl.searchParams.append('redirect_uri', process.env.REDIRECT_URI);

  return authUrl.toString();
}
```

---

## Input Validation

### 1. Validate All Tool Parameters

```javascript
import Ajv from 'ajv';
const ajv = new Ajv();

function validateToolInput(schema, input) {
  const validate = ajv.compile(schema);
  const valid = validate(input);

  if (!valid) {
    throw new McpError(
      ErrorCode.InvalidParams,
      `Invalid input: ${ajv.errorsText(validate.errors)}`
    );
  }

  return true;
}

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const tool = findTool(request.params.name);
  const args = request.params.arguments;

  // Validate against schema
  validateToolInput(tool.definition.function.parameters, args);

  // Execute tool
  return await executeTool(tool, args);
});
```

### 2. Sanitize String Inputs

```javascript
function sanitizeString(str, maxLength = 1000) {
  if (typeof str !== 'string') {
    throw new Error('Input must be a string');
  }

  // Limit length
  if (str.length > maxLength) {
    throw new Error(`Input exceeds maximum length of ${maxLength}`);
  }

  // Remove null bytes
  str = str.replace(/\0/g, '');

  // Trim whitespace
  str = str.trim();

  return str;
}

function sanitizeUrl(url) {
  try {
    const parsed = new URL(url);

    // Only allow http and https
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Invalid protocol');
    }

    return parsed.toString();
  } catch (error) {
    throw new Error('Invalid URL');
  }
}
```

### 3. Prevent SQL Injection

**❌ NEVER do this:**
```javascript
const query = `SELECT * FROM users WHERE email = '${userInput}'`;
```

**✅ DO this:**
```javascript
// Use parameterized queries
const query = 'SELECT * FROM users WHERE email = $1';
const result = await db.query(query, [userInput]);

// Or use an ORM
const user = await User.findOne({ where: { email: userInput } });
```

### 4. Prevent Command Injection

**❌ NEVER do this:**
```javascript
import { exec } from 'child_process';
exec(`convert ${userInput} output.png`);  // DANGEROUS!
```

**✅ DO this:**
```javascript
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

// Use execFile with array of arguments
async function convertImage(inputPath) {
  // Validate input path
  if (!/^[a-zA-Z0-9_\-\.\/]+$/.test(inputPath)) {
    throw new Error('Invalid file path');
  }

  try {
    const { stdout } = await execFileAsync('convert', [
      inputPath,
      'output.png'
    ]);
    return stdout;
  } catch (error) {
    throw new Error('Conversion failed');
  }
}
```

### 5. Validate File Uploads

```javascript
import path from 'path';
import { promises as fs } from 'fs';

async function validateUpload(filePath, options = {}) {
  const {
    maxSize = 10 * 1024 * 1024,  // 10MB
    allowedExtensions = ['.jpg', '.png', '.pdf'],
    allowedMimeTypes = ['image/jpeg', 'image/png', 'application/pdf']
  } = options;

  // Check file exists
  const stats = await fs.stat(filePath);

  // Check size
  if (stats.size > maxSize) {
    throw new Error(`File too large: ${stats.size} bytes`);
  }

  // Check extension
  const ext = path.extname(filePath).toLowerCase();
  if (!allowedExtensions.includes(ext)) {
    throw new Error(`Invalid file type: ${ext}`);
  }

  // Verify MIME type (don't trust extension alone)
  const { fileTypeFromFile } = await import('file-type');
  const type = await fileTypeFromFile(filePath);

  if (!type || !allowedMimeTypes.includes(type.mime)) {
    throw new Error('File type mismatch');
  }

  return true;
}
```

---

## Secrets Management

### 1. Environment-Specific Configs

```javascript
// config.js
const config = {
  development: {
    apiUrl: 'http://localhost:3000',
    logLevel: 'debug'
  },
  production: {
    apiUrl: process.env.API_URL,
    logLevel: 'error'
  }
};

const env = process.env.NODE_ENV || 'development';
export default config[env];
```

### 2. Rotate Credentials Regularly

```javascript
// Check credential age
function checkCredentialAge() {
  const lastRotation = new Date(process.env.CREDENTIAL_ROTATION_DATE);
  const daysSinceRotation = (Date.now() - lastRotation) / (1000 * 60 * 60 * 24);

  if (daysSinceRotation > 90) {
    console.error('WARNING: Credentials older than 90 days. Rotation recommended.');
  }
}
```

### 3. Use Secret Management Services

```javascript
// Example with AWS Secrets Manager
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

async function getSecret(secretName) {
  const client = new SecretsManagerClient({ region: 'us-east-1' });

  try {
    const response = await client.send(
      new GetSecretValueCommand({ SecretId: secretName })
    );
    return JSON.parse(response.SecretString);
  } catch (error) {
    console.error('Failed to retrieve secret:', error);
    throw error;
  }
}

// Usage
const credentials = await getSecret('prod/mcp-server/credentials');
```

---

## API Security

### 1. Rate Limiting

```javascript
class RateLimiter {
  constructor(maxRequests = 100, windowMs = 60000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.requests = new Map();
  }

  checkLimit(clientId) {
    const now = Date.now();
    const clientRequests = this.requests.get(clientId) || [];

    // Remove old requests outside window
    const recentRequests = clientRequests.filter(
      time => now - time < this.windowMs
    );

    if (recentRequests.length >= this.maxRequests) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        'Rate limit exceeded. Try again later.'
      );
    }

    recentRequests.push(now);
    this.requests.set(clientId, recentRequests);

    return true;
  }

  cleanup() {
    const now = Date.now();
    for (const [clientId, requests] of this.requests.entries()) {
      const recent = requests.filter(time => now - time < this.windowMs);
      if (recent.length === 0) {
        this.requests.delete(clientId);
      } else {
        this.requests.set(clientId, recent);
      }
    }
  }
}

const rateLimiter = new RateLimiter(100, 60000);

// Clean up old entries every 5 minutes
setInterval(() => rateLimiter.cleanup(), 5 * 60 * 1000);
```

### 2. Request Signing

```javascript
import crypto from 'crypto';

function signRequest(payload, secret) {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(JSON.stringify(payload));
  return hmac.digest('hex');
}

function verifyRequest(payload, signature, secret) {
  const expectedSignature = signRequest(payload, secret);
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}

// Usage in tool
async function secureApiCall(data) {
  const signature = signRequest(data, process.env.API_SECRET);

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Signature': signature
    },
    body: JSON.stringify(data)
  });

  return response.json();
}
```

### 3. HTTPS Enforcement

```javascript
function enforceHttps(url) {
  const parsed = new URL(url);

  if (parsed.protocol !== 'https:') {
    // In production, reject HTTP
    if (process.env.NODE_ENV === 'production') {
      throw new Error('HTTPS required in production');
    }
    // In development, upgrade to HTTPS
    console.warn('WARNING: Upgrading HTTP to HTTPS');
    parsed.protocol = 'https:';
  }

  return parsed.toString();
}
```

### 4. Certificate Validation

```javascript
import https from 'https';

// Custom agent with strict certificate validation
const httpsAgent = new https.Agent({
  rejectUnauthorized: true,  // Never set to false in production
  minVersion: 'TLSv1.2',
  maxVersion: 'TLSv1.3'
});

async function secureFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    agent: httpsAgent
  });
}
```

---

## Network Security

### 1. Allowlist External Domains

```javascript
const ALLOWED_DOMAINS = [
  'api.example.com',
  'auth.example.com',
  'data.example.com'
];

function validateDomain(url) {
  const parsed = new URL(url);

  if (!ALLOWED_DOMAINS.includes(parsed.hostname)) {
    throw new Error(`Domain not allowed: ${parsed.hostname}`);
  }

  return true;
}

async function safeFetch(url, options) {
  validateDomain(url);
  return fetch(url, options);
}
```

### 2. Timeout All Requests

```javascript
async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return response;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Request timeout');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
```

### 3. Prevent SSRF Attacks

```javascript
import dns from 'dns/promises';
import { isIP } from 'net';

const BLOCKED_IPS = [
  '127.0.0.1',
  '::1',
  '169.254.169.254',  // AWS metadata
  '0.0.0.0'
];

const BLOCKED_RANGES = [
  /^10\./,          // Private network
  /^172\.(1[6-9]|2\d|3[01])\./,  // Private network
  /^192\.168\./,    // Private network
  /^fe80:/          // Link-local IPv6
];

async function checkUrl(url) {
  const parsed = new URL(url);
  const hostname = parsed.hostname;

  // Check if hostname is IP
  if (isIP(hostname)) {
    if (BLOCKED_IPS.includes(hostname)) {
      throw new Error('Blocked IP address');
    }

    for (const range of BLOCKED_RANGES) {
      if (range.test(hostname)) {
        throw new Error('Private IP range blocked');
      }
    }
  }

  // Resolve hostname and check IPs
  try {
    const addresses = await dns.resolve4(hostname);
    for (const addr of addresses) {
      if (BLOCKED_IPS.includes(addr)) {
        throw new Error('Hostname resolves to blocked IP');
      }
      for (const range of BLOCKED_RANGES) {
        if (range.test(addr)) {
          throw new Error('Hostname resolves to private IP');
        }
      }
    }
  } catch (error) {
    throw new Error(`DNS resolution failed: ${error.message}`);
  }

  return true;
}
```

---

## Code Security

### 1. Dependency Security

```bash
# Regular security audits
npm audit
npm audit fix

# Use automated tools
npm install -g snyk
snyk test
snyk monitor

# Keep dependencies updated
npm outdated
npm update
```

**package.json:**
```json
{
  "scripts": {
    "security-check": "npm audit && snyk test",
    "preinstall": "npm audit"
  }
}
```

### 2. Avoid eval() and Function()

**❌ NEVER do this:**
```javascript
const code = userInput;
eval(code);  // EXTREMELY DANGEROUS

const fn = new Function(userInput);
fn();  // ALSO DANGEROUS
```

**✅ DO this:**
```javascript
// Parse as JSON if you need data
const data = JSON.parse(userInput);

// Use safe alternatives for dynamic code
import vm from 'vm';
const sandbox = { result: null };
vm.createContext(sandbox);
vm.runInContext('result = 1 + 1', sandbox, { timeout: 1000 });
```

### 3. Secure Error Handling

```javascript
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const result = await executeTool(request);
    return result;
  } catch (error) {
    // Log full error server-side
    console.error('[ERROR] Tool execution failed:', {
      tool: request.params.name,
      error: error.message,
      stack: error.stack
    });

    // Return sanitized error to client
    throw new McpError(
      ErrorCode.InternalError,
      // Don't leak sensitive details
      process.env.NODE_ENV === 'development'
        ? error.message
        : 'Tool execution failed'
    );
  }
});
```

---

## Deployment Security

### 1. Docker Security

**Dockerfile best practices:**

```dockerfile
# Use specific version, not 'latest'
FROM node:22.12-alpine

# Run as non-root user
RUN addgroup -g 1001 -S mcpuser && \
    adduser -u 1001 -S mcpuser -G mcpuser

WORKDIR /app

# Copy only necessary files
COPY package*.json ./
RUN npm ci --only=production

COPY . .

# Remove dev dependencies
RUN npm prune --production

# Switch to non-root user
USER mcpuser

# Don't expose unnecessary ports
EXPOSE 3001

# Use exec form for ENTRYPOINT
ENTRYPOINT ["node", "mcpServer.js"]
```

**Docker run security:**
```bash
# Run with limited capabilities
docker run -i --rm \
  --cap-drop=ALL \
  --security-opt=no-new-privileges \
  --read-only \
  --tmpfs /tmp \
  --env-file=.env \
  my-mcp-server
```

### 2. Process Isolation

```bash
# Use PM2 with cluster mode
pm2 start mcpServer.js -i max --max-memory-restart 200M

# Or use systemd for isolation
# /etc/systemd/system/mcp-server.service
[Unit]
Description=MCP Server
After=network.target

[Service]
Type=simple
User=mcpuser
WorkingDirectory=/opt/mcp-server
Environment=NODE_ENV=production
ExecStart=/usr/bin/node mcpServer.js
Restart=on-failure
RestartSec=10

# Security
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/mcp-server/logs

[Install]
WantedBy=multi-user.target
```

### 3. Firewall Configuration

```bash
# UFW (Ubuntu)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 3001/tcp
sudo ufw enable

# iptables
sudo iptables -A INPUT -p tcp --dport 3001 -j ACCEPT
sudo iptables -A INPUT -j DROP
```

---

## Monitoring & Auditing

### 1. Security Logging

```javascript
import winston from 'winston';

const securityLogger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({
      filename: 'security.log',
      level: 'warn'
    })
  ]
});

function logSecurityEvent(event, details) {
  securityLogger.warn({
    timestamp: new Date().toISOString(),
    event: event,
    ...details
  });
}

// Usage
logSecurityEvent('auth_failure', {
  tool: 'get_user_info',
  reason: 'invalid_token'
});

logSecurityEvent('rate_limit_exceeded', {
  clientId: 'client-123',
  endpoint: '/tools/call'
});
```

### 2. Audit Trail

```javascript
class AuditLog {
  constructor() {
    this.logs = [];
  }

  log(action, user, resource, result) {
    this.logs.push({
      timestamp: Date.now(),
      action,
      user,
      resource,
      result,
      ip: this.getClientIp()
    });

    // Persist to database or file
    this.persist();
  }

  persist() {
    // Write to secure log storage
  }

  getClientIp() {
    // Get client IP from request
  }
}

const auditLog = new AuditLog();

// Log tool executions
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const startTime = Date.now();
  let result = 'success';

  try {
    const response = await executeTool(request);
    return response;
  } catch (error) {
    result = 'failure';
    throw error;
  } finally {
    auditLog.log(
      'tool_execution',
      'system',
      request.params.name,
      result
    );
  }
});
```

### 3. Intrusion Detection

```javascript
class IntrusionDetector {
  constructor() {
    this.suspiciousPatterns = [
      /(\.\.|\/etc\/|\/proc\/)/i,  // Path traversal
      /(union|select|insert|delete)/i,  // SQL injection
      /<script|javascript:|onerror=/i,  // XSS
      /(\$\{|<%|<\?)/  // Template injection
    ];
  }

  checkInput(input) {
    const inputStr = JSON.stringify(input);

    for (const pattern of this.suspiciousPatterns) {
      if (pattern.test(inputStr)) {
        logSecurityEvent('suspicious_input', {
          pattern: pattern.toString(),
          input: inputStr.substring(0, 100)
        });
        throw new Error('Suspicious input detected');
      }
    }

    return true;
  }
}

const detector = new IntrusionDetector();
```

---

## Security Checklist

Before deploying your MCP server:

- [ ] All secrets stored in environment variables
- [ ] `.env` file in `.gitignore`
- [ ] Input validation on all parameters
- [ ] Rate limiting implemented
- [ ] HTTPS enforced
- [ ] Timeouts on all external requests
- [ ] Error messages don't leak sensitive info
- [ ] Dependencies audited (`npm audit`)
- [ ] Running as non-root user
- [ ] Logging enabled for security events
- [ ] Regular security updates scheduled
- [ ] Firewall configured
- [ ] Domain allowlist configured
- [ ] SSRF protection implemented
- [ ] File upload validation (if applicable)

---

## Incident Response

If you discover a security issue:

1. **Isolate:** Stop the affected server immediately
2. **Assess:** Determine scope of breach
3. **Contain:** Rotate all credentials
4. **Investigate:** Review logs for unauthorized access
5. **Remediate:** Fix vulnerability
6. **Document:** Record incident details
7. **Notify:** Inform affected parties if required

---

## Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)
- [CWE Top 25](https://cwe.mitre.org/top25/)
- [npm Security Advisories](https://www.npmjs.com/advisories)

Remember: Security is an ongoing process, not a one-time task. Stay vigilant! 🔒
