import postgres, { type Sql, type TransactionSql } from 'postgres';
import { generateEmbedding } from './embeddings';
import { logger } from './logger';
import type {
  ListMemoriesOptions,
  Memory,
  MemoryAccess,
  MemoryRepository,
  MemorySearchResult,
  MemoryStats,
  SearchMemoryOptions,
} from './types';

interface MemoryRow {
  id: string;
  scope_id: string;
  content: string;
  category: string | null;
  metadata: Record<string, unknown> | null;
  source_ref: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface SearchRow extends MemoryRow {
  similarity: number | string;
}

interface StatsRow {
  total_memories: number | string;
  total_categories: number | string;
  oldest_memory: Date | string | null;
  newest_memory: Date | string | null;
}

function toMemory(row: MemoryRow): Memory {
  return {
    id: row.id,
    scopeId: row.scope_id,
    content: row.content,
    category: row.category,
    metadata: row.metadata ?? {},
    sourceRef: row.source_ref,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function vectorLiteral(vector: number[]): string {
  return `[${vector.join(',')}]`;
}

async function setTransactionAccess(tx: TransactionSql, access: MemoryAccess): Promise<void> {
  await tx`
    SELECT
      set_config('app.owner_id', ${access.ownerId}, true),
      set_config('app.scope_id', ${access.scopeId}, true)
  `;
}

export function createMemoryRepository(
  database: Pick<Sql, 'begin'>,
  embed: (text: string) => Promise<number[]> = generateEmbedding,
): MemoryRepository {
  return {
    async addMemory(access, content, input = {}) {
      try {
        const embedding = await embed(content);
        return await database.begin(async (tx) => {
          await setTransactionAccess(tx, access);
          const rows = await tx<MemoryRow[]>`
            INSERT INTO mcp_private.memories (
              owner_id, scope_id, content, embedding, category, metadata, source_ref, status
            )
            VALUES (
              ${access.ownerId}, ${access.scopeId}, ${content}, ${vectorLiteral(embedding)}::extensions.vector,
              ${input.category ?? null}, ${JSON.stringify(input.metadata ?? {})}::jsonb,
              ${input.sourceRef ?? null}, 'active'
            )
            RETURNING id, scope_id, content, category, metadata, source_ref, created_at, updated_at
          `;
          if (!rows[0]) throw new Error('Memory insert returned no row');
          return toMemory(rows[0]);
        });
      } catch (error) {
        logger.error('memory_add_failed', error, { operation: 'add_memory' });
        throw new Error('Memory operation failed');
      }
    },

    async searchMemories(access, query, options: SearchMemoryOptions = {}): Promise<MemorySearchResult[]> {
      try {
        const embedding = await embed(query);
        return await database.begin(async (tx) => {
          await setTransactionAccess(tx, access);
          const rows = await tx<SearchRow[]>`
            SELECT id, scope_id, content, category, metadata, source_ref,
                   created_at, updated_at, similarity
            FROM mcp_private.search_memories(
              ${access.ownerId}, ${access.scopeId}, ${vectorLiteral(embedding)}::extensions.vector,
              ${options.category ?? null}, ${options.threshold ?? 0.5}, ${options.limit ?? 10}
            )
          `;
          return rows.map((row) => ({ ...toMemory(row), similarity: Number(row.similarity) }));
        });
      } catch (error) {
        logger.error('memory_search_failed', error, { operation: 'search_memory' });
        throw new Error('Memory operation failed');
      }
    },

    async listMemories(access, options: ListMemoriesOptions = {}) {
      try {
        return await database.begin(async (tx) => {
          await setTransactionAccess(tx, access);
          const rows = await tx<MemoryRow[]>`
            SELECT id, scope_id, content, category, metadata, source_ref, created_at, updated_at
            FROM mcp_private.memories
            WHERE owner_id = ${access.ownerId}
              AND scope_id = ${access.scopeId}
              AND status = 'active'
              AND (${options.category ?? null}::text IS NULL OR category = ${options.category ?? null})
            ORDER BY created_at DESC, id DESC
            LIMIT ${options.limit ?? 50} OFFSET ${options.offset ?? 0}
          `;
          return rows.map(toMemory);
        });
      } catch (error) {
        logger.error('memory_list_failed', error, { operation: 'list_memories' });
        throw new Error('Memory operation failed');
      }
    },

    async deleteMemory(access, id) {
      try {
        return await database.begin(async (tx) => {
          await setTransactionAccess(tx, access);
          const rows = await tx<{ id: string }[]>`
            DELETE FROM mcp_private.memories
            WHERE id = ${id}::uuid
              AND owner_id = ${access.ownerId}
              AND scope_id = ${access.scopeId}
              AND status = 'active'
            RETURNING id
          `;
          return rows.length > 0;
        });
      } catch (error) {
        logger.error('memory_delete_failed', error, { operation: 'delete_memory' });
        throw new Error('Memory operation failed');
      }
    },

    async getMemoryStats(access): Promise<MemoryStats> {
      try {
        return await database.begin(async (tx) => {
          await setTransactionAccess(tx, access);
          const rows = await tx<StatsRow[]>`
            SELECT count(*)::int AS total_memories,
                   count(DISTINCT category)::int AS total_categories,
                   min(created_at) AS oldest_memory,
                   max(created_at) AS newest_memory
            FROM mcp_private.memories
            WHERE owner_id = ${access.ownerId}
              AND scope_id = ${access.scopeId}
              AND status = 'active'
          `;
          const row = rows[0];
          if (!row) throw new Error('Memory stats returned no row');
          return {
            totalMemories: Number(row.total_memories),
            totalCategories: Number(row.total_categories),
            oldestMemory: row.oldest_memory ? new Date(row.oldest_memory) : null,
            newestMemory: row.newest_memory ? new Date(row.newest_memory) : null,
          };
        });
      } catch (error) {
        logger.error('memory_stats_failed', error, { operation: 'memory_stats' });
        throw new Error('Memory operation failed');
      }
    },
  };
}

let client: Sql | undefined;
let repository: MemoryRepository | undefined;

function getRepository(): MemoryRepository {
  if (repository) return repository;
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) throw new Error('Memory service is not configured');

  client = postgres(connectionString, {
    ssl: 'require',
    max: 1,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  repository = createMemoryRepository(client);
  return repository;
}

export const addMemory = (...args: Parameters<MemoryRepository['addMemory']>) => getRepository().addMemory(...args);
export const searchMemories = (...args: Parameters<MemoryRepository['searchMemories']>) => getRepository().searchMemories(...args);
export const listMemories = (...args: Parameters<MemoryRepository['listMemories']>) => getRepository().listMemories(...args);
export const deleteMemory = (...args: Parameters<MemoryRepository['deleteMemory']>) => getRepository().deleteMemory(...args);
export const getMemoryStats = (...args: Parameters<MemoryRepository['getMemoryStats']>) => getRepository().getMemoryStats(...args);

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_DB_URL);
}

export function closeDatabase(): Promise<void> {
  const current = client;
  client = undefined;
  repository = undefined;
  return current ? current.end({ timeout: 1 }).then(() => undefined) : Promise.resolve();
}
