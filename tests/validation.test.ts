import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AddMemorySchema,
  DeleteMemorySchema,
  ListMemoriesSchema,
  SearchMemorySchema,
} from '../lib/validation';

test('all memory operations require an explicit bounded scope', () => {
  assert.equal(AddMemorySchema.safeParse({ content: 'remember this' }).success, false);
  assert.equal(SearchMemorySchema.safeParse({ query: 'find it' }).success, false);
  assert.equal(ListMemoriesSchema.safeParse({}).success, false);
  assert.equal(DeleteMemorySchema.safeParse({ id: '00000000-0000-4000-8000-000000000001' }).success, false);
  assert.equal(ListMemoriesSchema.safeParse({ scope: 'global' }).success, true);
  assert.equal(ListMemoriesSchema.safeParse({ scope: 'x'.repeat(129) }).success, false);
});

test('memory inputs enforce bounded content, metadata and list parameters', () => {
  assert.equal(AddMemorySchema.safeParse({ scope: 'project-a', content: 'x'.repeat(10001) }).success, false);
  assert.equal(SearchMemorySchema.safeParse({ scope: 'project-a', query: 'x', limit: 51 }).success, false);
  assert.equal(ListMemoriesSchema.safeParse({ scope: 'project-a', limit: 100, offset: 0 }).success, true);
  assert.equal(ListMemoriesSchema.safeParse({ scope: 'project-a', limit: 101 }).success, false);
});

