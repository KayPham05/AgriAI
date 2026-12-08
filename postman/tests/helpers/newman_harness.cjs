'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { once } = require('node:events');
const newman = require('newman');

// Caller supplies NODE_PATH; never install or resolve a machine-specific dependency here.
assert.equal(require('newman/package.json').version, '6.2.3', 'Use Newman 6.2.3');
const collectionPath = process.env.POSTMAN_COLLECTION_PATH
  ? path.resolve(process.env.POSTMAN_COLLECTION_PATH)
  : path.resolve(__dirname, '../../AgriVision-API.postman_collection.json');
const source = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
const USER = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const PROFILE = '33333333-3333-4333-8333-333333333333';
const CHALLENGE = '44444444-4444-4444-8444-444444444444';
const RUN = 'synthetic-regression';

function selectRequests(names) {
  const collection = structuredClone(source);
  const wanted = new Set(names);
  collection.item = collection.item.flatMap(folder => {
    folder.item = folder.item.filter(item => wanted.has(item.name));
    return folder.item.length ? [folder] : [];
  });
  const selected = collection.item.flatMap(folder => folder.item);
  assert.equal(selected.length, wanted.size, 'Every named real request must exist exactly once');
  // Only upload bytes are synthetic; scripts, auth, URL and control flow stay unchanged.
  for (const item of selected) {
    for (const field of item.request.body?.formdata || []) {
      if (field.type === 'file') field.src = path.resolve(__dirname, '../fixtures/upload.txt');
    }
  }
  return collection;
}

function folderRequests(prefix) {
  const folder = source.item.find(item => item.name.startsWith(prefix));
  assert.ok(folder, `Missing folder ${prefix}`);
  return folder.item.map(item => item.name);
}

function failureText(summary) {
  return summary.run.failures.map(f => `${f.source?.name}: ${f.error?.message}`).join('\n');
}

// Each test owns its server, variables and mutable fake state. Tests run sequentially.
async function runMock(names, respond, variables = {}) {
  const requests = [];
  const unexpected = [];
  const blocked = [];
  const server = http.createServer(async (req, res) => {
    try {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const url = new URL(req.url, 'http://127.0.0.1');
      const request = { method: req.method, path: url.pathname, query: url.searchParams, raw, headers: req.headers };
      if (req.headers['content-type']?.includes('application/json') && raw) {
        request.body = JSON.parse(raw);
      }
      requests.push(request);
      const reply = await respond(request);
      if (!reply) unexpected.push(`${req.method} ${req.url}`);
      res.writeHead(reply?.status ?? 500, { 'Content-Type': 'application/json' });
      res.end(reply?.raw ?? JSON.stringify(reply?.body ?? {}));
    } catch (error) {
      unexpected.push(error.message);
      res.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const originalConnect = net.Socket.prototype.connect;
  // Enforce the boundary below HTTP: also covers pm.sendRequest, redirects and proxies.
  net.Socket.prototype.connect = function (...args) {
    const input = Array.isArray(args[0]) ? args[0] : args;
    const options = typeof input[0] === 'object' ? input[0] : { port: input[0], host: input[1] };
    if (options.host !== '127.0.0.1' || Number(options.port) !== port || options.path) {
      const error = new Error(`Blocked non-mock connection: ${options.host}:${options.port}`);
      blocked.push(error.message);
      process.nextTick(() => this.destroy(error));
      return this;
    }
    return originalConnect.apply(this, args);
  };
  try {
    const values = {
      fixtureRunId: RUN, userSessionRunId: RUN, adminSessionRunId: RUN,
      targetUserRunId: RUN, auth_token: 'synthetic-user-token',
      admin_auth_token: 'synthetic-admin-token', userId: USER, targetUserId: USER,
      adminUserId: ADMIN, enable_r2_tests: 'false', login_password: 'Synthetic!Pass123',
      admin_password: 'Synthetic!Admin123', admin_email: 'admin@example.com',
      ...variables, base_url: `http://127.0.0.1:${port}`,
    };
    const summary = await new Promise((resolve, reject) => {
      newman.run({
        collection: selectRequests(names),
        environment: { name: 'Synthetic localhost regression', values:
          Object.entries(values).map(([key, value]) => ({ key, value: String(value), enabled: true })) },
        reporters: [], timeout: 20000, timeoutRequest: 3000, timeoutScript: 10000,
        ignoreRedirects: true,
      }, (error, result) => error ? reject(error) : resolve(result));
    });
    assert.deepEqual(blocked, [], 'No connection may leave the test mock');
    assert.deepEqual(unexpected, [], 'Unexpected HTTP request(s)');
    const transportErrors = summary.run.executions.filter(execution => execution.requestError);
    assert.deepEqual(transportErrors.map(e => e.requestError.message), [], 'HTTP transport must succeed');
    return { summary, requests, environment: summary.environment };
  } finally {
    net.Socket.prototype.connect = originalConnect;
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

module.exports = { runMock, folderRequests, failureText, USER, ADMIN, PROFILE, CHALLENGE, RUN };
