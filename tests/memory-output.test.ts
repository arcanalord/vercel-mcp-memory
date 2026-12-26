import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatMemoryCollection,
  MAX_MEMORY_RESPONSE_BYTES,
} from '../lib/memory-output';
import type { Memory, MemorySearchResult } from '../lib/types';

function memory(overrides: Partial<Memory> = {}): Memory {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    scopeId: 'project-a',
    content: 'Use a short approved project decision.',
    category: 'decision',
    metadata: { sourceVersion: 'v1', verifiedAt: '2026-12-26', privateNote: 'must not be returned' },
    sourceRef: 'https://example.test/source/1',
    createdAt: new Date('2026-12-26T10:00:00.000Z'),
    updatedAt: new Date('2026-12-26T11:00:00.000Z'),
    ...overrides,
  };
}

test('structured memory output includes identity, source and timestamps but excludes metadata', () => {
  const item: MemorySearchResult = { ...memory(), similarity: 0.91 };
  const result = formatMemoryCollection([item], { kind: 'search' });

  assert.deepEqual(result.structuredContent.memories[0], {
    id: item.id,
    scopeId: item.scopeId,
    content: item.content,
    category: item.category,
    sourceRef: item.sourceRef,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
    similarity: 0.91,
  });
  assert.doesNotMatch(JSON.stringify(result), /privateNote|ownerId|embedding/);
  assert.match(result.text, new RegExp(item.id));
  assert.match(result.text, /https:\/\/example\.test\/source\/1/);
});

test('list output stays bounded and provides an offset when the byte cap omits records', () => {
  const items = Array.from({ length: 24 }, (_, index) => memory({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    content: `Memory ${index}: ${'x'.repeat(10000)}`,
  }));
  const result = formatMemoryCollection(items, { kind: 'list', offset: 20 });
  const bytes = Buffer.byteLength(JSON.stringify({
    structuredContent: result.structuredContent,
    content: [{ type: 'text', text: result.text }],
  }), 'utf8');

  assert.ok(bytes <= MAX_MEMORY_RESPONSE_BYTES);
  assert.equal(result.structuredContent.truncated, true);
  assert.equal(result.structuredContent.nextOffset, 20 + result.structuredContent.memories.length);
  assert.ok(result.structuredContent.memories.length > 0);
  assert.ok(result.structuredContent.memories.length < items.length);
});

test('search output uses null continuation and reports an empty result clearly', () => {
  const empty = formatMemoryCollection([], { kind: 'search' });
  assert.deepEqual(empty.structuredContent, { memories: [], truncated: false, nextOffset: null });
  assert.equal(empty.text, 'No memories found.');
});
