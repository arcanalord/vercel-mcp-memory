import assert from 'node:assert/strict';
import test from 'node:test';
import { enforceRequestBodyLimit, MAX_MCP_BODY_BYTES } from '../lib/request-body';

test('oversized declared MCP request bodies are rejected before parsing', async () => {
  const request = new Request('https://memory.test/api/mcp', {
    method: 'POST',
    headers: { 'content-length': String(MAX_MCP_BODY_BYTES + 1) },
    body: '{}',
  });
  const result = await enforceRequestBodyLimit(request);

  assert.ok(result.response);
  assert.equal(result.response.status, 413);
  assert.deepEqual(await result.response.json(), { error: 'request_too_large' });
});

test('chunked MCP bodies are measured and bounded even without content-length', async () => {
  const oversized = new Uint8Array(MAX_MCP_BODY_BYTES + 1);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(oversized);
      controller.close();
    },
  });
  const request = new Request('https://memory.test/api/mcp', {
    method: 'POST',
    body: stream,
    duplex: 'half',
  } as RequestInit & { duplex: 'half' });
  const result = await enforceRequestBodyLimit(request);

  assert.ok(result.response);
  assert.equal(result.response.status, 413);
});

test('bounded request bodies are forwarded unchanged', async () => {
  const request = new Request('https://memory.test/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"jsonrpc":"2.0"}',
  });
  const result = await enforceRequestBodyLimit(request);

  assert.ok(result.request);
  assert.equal(await result.request.text(), '{"jsonrpc":"2.0"}');
});
