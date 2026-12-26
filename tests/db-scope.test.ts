import assert from 'node:assert/strict';
import test from 'node:test';
import type { Sql, TransactionSql } from 'postgres';
import { createMemoryRepository } from '../lib/db';
import type { MemoryAccess } from '../lib/types';

const access: MemoryAccess = { ownerId: 'owner-a', scopeId: 'project-a' };

function makeDatabase() {
  const transactions: Array<Array<{ text: string; values: unknown[] }>> = [];
  const database = {
    begin: async (callback: (tx: TransactionSql) => Promise<unknown>) => {
      const calls: Array<{ text: string; values: unknown[] }> = [];
      transactions.push(calls);
      const tx = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const text = strings.join(' ? ');
        calls.push({ text, values });
        if (text.includes('INSERT INTO mcp_private.memories')) {
          return [{
            id: '00000000-0000-4000-8000-000000000001', scope_id: access.scopeId,
            content: 'fixture', category: null, metadata: {}, source_ref: null,
            created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
          }];
        }
        if (text.includes('DELETE FROM mcp_private.memories')) return [{ id: 'deleted' }];
        if (text.includes('count(*)')) return [{ total_memories: 1, total_categories: 1, oldest_memory: null, newest_memory: null }];
        if (text.includes('mcp_private.search_memories')) return [{
          id: '00000000-0000-4000-8000-000000000001', scope_id: access.scopeId,
          content: 'fixture', category: null, metadata: {}, source_ref: null,
          created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z', similarity: 0.9,
        }];
        return [];
      }) as unknown as TransactionSql;
      return callback(tx);
    },
  } as unknown as Pick<Sql, 'begin'>;
  return { database, transactions };
}

test('every repository operation sets transaction-local owner and scope', async () => {
  const { database, transactions } = makeDatabase();
  const repository = createMemoryRepository(database, async () => [0.1, 0.2]);

  await repository.addMemory(access, 'fixture');
  await repository.searchMemories(access, 'fixture');
  await repository.listMemories(access);
  await repository.deleteMemory(access, '00000000-0000-4000-8000-000000000001');
  await repository.getMemoryStats(access);

  assert.equal(transactions.length, 5);
  for (const calls of transactions) {
    assert.match(calls[0].text, /app\.owner_id/);
    assert.match(calls[0].text, /app\.scope_id/);
    assert.deepEqual(calls[0].values, [access.ownerId, access.scopeId]);
  }
});

test('queries carry both owner and scope, and do not return embedding vectors', async () => {
  const { database, transactions } = makeDatabase();
  const repository = createMemoryRepository(database, async () => [0.1, 0.2]);
  await repository.addMemory(access, 'fixture');
  await repository.searchMemories(access, 'fixture');
  await repository.listMemories(access);
  await repository.deleteMemory(access, '00000000-0000-4000-8000-000000000001');
  await repository.getMemoryStats(access);

  const operationQueries = transactions.map((calls) => calls[1]);
  for (const query of operationQueries) {
    assert.ok(query.values.includes(access.ownerId));
    assert.ok(query.values.includes(access.scopeId));
    assert.doesNotMatch(query.text, /embedding::text|SELECT\s+embedding\b/i);
  }
  assert.match(operationQueries[1].text, /mcp_private\.search_memories/);
  assert.match(operationQueries[2].text, /owner_id =\s+\?/);
  assert.match(operationQueries[2].text, /scope_id =\s+\?/);
  assert.match(operationQueries[3].text, /owner_id =\s+\?/);
  assert.match(operationQueries[3].text, /scope_id =\s+\?/);
});

test('list, delete and stats do not call the embedding provider', async () => {
  const { database } = makeDatabase();
  let embeddingCalls = 0;
  const repository = createMemoryRepository(database, async () => {
    embeddingCalls += 1;
    throw new Error('read path must not embed');
  });

  await repository.listMemories(access);
  await repository.deleteMemory(access, '00000000-0000-4000-8000-000000000001');
  await repository.getMemoryStats(access);

  assert.equal(embeddingCalls, 0);
});
