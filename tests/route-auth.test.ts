import assert from 'node:assert/strict';
import test from 'node:test';
import { GET as mcpGet } from '../app/api/mcp/route';
import { GET as healthGet } from '../app/api/health/route';

test('MCP endpoint rejects unauthenticated GET requests', async () => {
  const response = await mcpGet(new Request('https://memory.test/api/mcp'));
  assert.equal(response.status, 401);
});

test('public health is limited to a generic liveness result', async () => {
  const response = await healthGet();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});
