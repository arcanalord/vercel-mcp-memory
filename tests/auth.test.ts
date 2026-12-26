import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createTokenVerifier,
  resolveMemoryAccess,
  tokenDigest,
} from '../lib/auth';

const token = 'a'.repeat(48);

function registry(overrides: Record<string, unknown> = {}) {
  return JSON.stringify([
    {
      id: 'opencode',
      tokenHash: tokenDigest(token),
      ownerId: 'owner-1',
      allowedScopes: ['global', 'project-a'],
      read: true,
      write: false,
      ...overrides,
    },
  ]);
}

test('missing or malformed token registry fails closed', async () => {
  assert.equal(await createTokenVerifier(undefined)(new Request('https://test/mcp'), token), undefined);
  assert.equal(await createTokenVerifier('{bad-json')(new Request('https://test/mcp'), token), undefined);
  assert.equal(await createTokenVerifier('[]')(new Request('https://test/mcp'), token), undefined);
});

test('a valid bearer returns only the configured identity and permissions', async () => {
  const info = await createTokenVerifier(registry())(new Request('https://test/mcp'), token);
  assert.ok(info);
  assert.equal(info.clientId, 'opencode');
  assert.deepEqual(info.scopes, ['memory:read']);
  assert.equal(resolveMemoryAccess(info, 'project-a', 'read').ownerId, 'owner-1');
});

test('wrong token and malformed token records are rejected', async () => {
  const verifier = createTokenVerifier(registry());
  assert.equal(await verifier(new Request('https://test/mcp'), 'wrong'), undefined);
  assert.equal(await createTokenVerifier(registry({ tokenHash: 'nope' }))(new Request('https://test/mcp'), token), undefined);
});

test('duplicate token digests and tokens with no permissions fail closed', async () => {
  const first = JSON.parse(registry())[0] as Record<string, unknown>;
  const duplicateDigest = { ...first, id: 'codex' };
  assert.equal(
    await createTokenVerifier(JSON.stringify([first, duplicateDigest]))(new Request('https://test/mcp'), token),
    undefined,
  );
  assert.equal(
    await createTokenVerifier(registry({ read: false, write: false }))(new Request('https://test/mcp'), token),
    undefined,
  );
});

test('scope is exact and permissions are enforced independently', async () => {
  const readOnly = await createTokenVerifier(registry())(new Request('https://test/mcp'), token);
  assert.throws(() => resolveMemoryAccess(readOnly, 'project-b', 'read'));
  assert.throws(() => resolveMemoryAccess(readOnly, 'project-a', 'write'));
  assert.equal(resolveMemoryAccess(readOnly, 'global', 'read').scopeId, 'global');
});

test('write-only token cannot read but can write in an allow-listed scope', async () => {
  const writeToken = 'b'.repeat(48);
  const info = await createTokenVerifier(JSON.stringify([{
    id: 'codex-writer',
    tokenHash: tokenDigest(writeToken),
    ownerId: 'owner-1',
    allowedScopes: ['project-a'],
    read: false,
    write: true,
  }]))(new Request('https://test/mcp'), writeToken);

  assert.ok(info);
  assert.deepEqual(info.scopes, ['memory:write']);
  assert.throws(() => resolveMemoryAccess(info, 'project-a', 'read'));
  assert.equal(resolveMemoryAccess(info, 'project-a', 'write').scopeId, 'project-a');
});

