import { createMcpHandler, withMcpAuth } from 'mcp-handler';
import {
  addMemory,
  deleteMemory,
  getMemoryStats,
  listMemories,
  searchMemories,
} from '@/lib/db';
import { resolveMemoryAccess, verifyMcpToken } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { formatMemoryCollection, MemoryCollectionOutputSchema } from '@/lib/memory-output';
import { enforceRequestBodyLimit } from '@/lib/request-body';
import {
  AddMemorySchema,
  DeleteMemorySchema,
  ListMemoriesSchema,
  MemoryStatsSchema,
  SearchMemorySchema,
} from '@/lib/validation';

export const runtime = 'nodejs';
export const maxDuration = 60;

function failedToolResult(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}

function safeFailure(tool: string, error: unknown) {
  const message = error instanceof Error && error.message === 'Access denied'
    ? 'Access denied'
    : 'Memory operation failed';
  logger.error('mcp_tool_failed', error, { tool });
  return failedToolResult(message);
}

const handler = createMcpHandler((server) => {
  server.registerTool(
    'add_memory',
    {
      title: 'Add memory',
      description: 'Store a memory in the explicitly selected personal or project scope.',
      inputSchema: AddMemorySchema,
    },
    async (args, context) => {
      try {
        const access = resolveMemoryAccess(context.http?.authInfo, args.scope, 'write');
        const memory = await addMemory(access, args.content, {
          category: args.category,
          metadata: args.metadata,
          sourceRef: args.sourceRef,
        });
        return { content: [{ type: 'text', text: `Memory saved. ID: ${memory.id}` }] };
      } catch (error) {
        return safeFailure('add_memory', error);
      }
    },
  );

  server.registerTool(
    'search_memory',
    {
      title: 'Search memories',
      description: 'Search one explicitly selected scope. Results include IDs, source references and timestamps in bounded structured output.',
      inputSchema: SearchMemorySchema,
      outputSchema: MemoryCollectionOutputSchema,
    },
    async (args, context) => {
      try {
        const access = resolveMemoryAccess(context.http?.authInfo, args.scope, 'read');
        const results = await searchMemories(access, args.query, args);
        const output = formatMemoryCollection(results, { kind: 'search' });
        return {
          content: [{ type: 'text', text: output.text }],
          structuredContent: output.structuredContent,
        };
      } catch (error) {
        return safeFailure('search_memory', error);
      }
    },
  );

  server.registerTool(
    'list_memories',
    {
      title: 'List memories',
      description: 'List memories from one explicitly selected scope. Results include IDs, source references and timestamps in bounded structured output.',
      inputSchema: ListMemoriesSchema,
      outputSchema: MemoryCollectionOutputSchema,
    },
    async (args, context) => {
      try {
        const access = resolveMemoryAccess(context.http?.authInfo, args.scope, 'read');
        const results = await listMemories(access, args);
        const output = formatMemoryCollection(results, { kind: 'list', offset: args.offset });
        return {
          content: [{ type: 'text', text: output.text }],
          structuredContent: output.structuredContent,
        };
      } catch (error) {
        return safeFailure('list_memories', error);
      }
    },
  );

  server.registerTool(
    'delete_memory',
    {
      title: 'Delete memory',
      description: 'Delete one memory from an explicitly selected scope.',
      inputSchema: DeleteMemorySchema,
    },
    async (args, context) => {
      try {
        const access = resolveMemoryAccess(context.http?.authInfo, args.scope, 'write');
        const deleted = await deleteMemory(access, args.id);
        return { content: [{ type: 'text', text: deleted ? 'Memory deleted.' : 'Memory not found.' }] };
      } catch (error) {
        return safeFailure('delete_memory', error);
      }
    },
  );

  server.registerTool(
    'memory_stats',
    {
      title: 'Memory statistics',
      description: 'Show counts and date range for one explicitly selected scope.',
      inputSchema: MemoryStatsSchema,
    },
    async (args, context) => {
      try {
        const access = resolveMemoryAccess(context.http?.authInfo, args.scope, 'read');
        const stats = await getMemoryStats(access);
        return {
          content: [{
            type: 'text',
            text: `Memories: ${stats.totalMemories}\nCategories: ${stats.totalCategories}\nOldest: ${stats.oldestMemory?.toISOString() ?? 'none'}\nNewest: ${stats.newestMemory?.toISOString() ?? 'none'}`,
          }],
        };
      } catch (error) {
        return safeFailure('memory_stats', error);
      }
    },
  );
}, {
  serverInfo: { name: 'vercel-mcp-memory', version: '2.0.0' },
  capabilities: { tools: {} },
});

const authenticatedHandler = withMcpAuth(handler, verifyMcpToken, { required: true });

export async function GET(request: Request): Promise<Response> {
  return authenticatedHandler(request);
}

export async function POST(request: Request): Promise<Response> {
  const bounded = await enforceRequestBodyLimit(request);
  if (bounded.response) return bounded.response;
  return authenticatedHandler(bounded.request);
}
