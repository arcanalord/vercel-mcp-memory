import { createHash, timingSafeEqual } from 'node:crypto';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { MemoryAccess } from './types';

const TokenRecordSchema = z
  .object({
    id: z.string().min(1).max(100),
    tokenHash: z.string().regex(/^[a-f0-9]{64}$/i),
    ownerId: z.string().min(1).max(128),
    allowedScopes: z.array(z.string().min(1).max(128)).min(1).max(100),
    read: z.boolean(),
    write: z.boolean(),
  })
  .strict()
  .refine((record) => record.read || record.write, 'token must allow at least one operation');

type TokenRecord = z.infer<typeof TokenRecordSchema>;
export type MemoryPermission = 'read' | 'write';

export function tokenDigest(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function parseRegistry(raw: string | undefined): TokenRecord[] | undefined {
  if (!raw || raw.length > 65536) return undefined;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 100) return undefined;
    const records: TokenRecord[] = [];
    const ids = new Set<string>();
    const digests = new Set<string>();
    for (const candidate of parsed) {
      const result = TokenRecordSchema.safeParse(candidate);
      if (!result.success) return undefined;
      const digest = result.data.tokenHash.toLowerCase();
      if (ids.has(result.data.id) || digests.has(digest)) return undefined;
      ids.add(result.data.id);
      digests.add(digest);
      records.push(result.data);
    }
    return records;
  } catch {
    return undefined;
  }
}

function matchesDigest(token: string, expectedHex: string): boolean {
  const actual = Buffer.from(tokenDigest(token), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createTokenVerifier(raw = process.env.MCP_API_TOKENS_JSON) {
  const records = parseRegistry(raw);

  return async (_request: Request, bearerToken?: string): Promise<AuthInfo | undefined> => {
    if (!records || !bearerToken || bearerToken.length < 32 || bearerToken.length > 512) return undefined;
    const record = records.find((item) => matchesDigest(bearerToken, item.tokenHash));
    if (!record) return undefined;

    const scopes = [
      ...(record.read ? ['memory:read'] : []),
      ...(record.write ? ['memory:write'] : []),
    ];

    return {
      token: bearerToken,
      clientId: record.id,
      scopes,
      extra: {
        tokenId: record.id,
        ownerId: record.ownerId,
        allowedScopes: record.allowedScopes,
        read: record.read,
        write: record.write,
      },
    };
  };
}

export function resolveMemoryAccess(
  authInfo: AuthInfo | undefined,
  scopeId: string,
  permission: MemoryPermission,
): MemoryAccess {
  const extra = authInfo?.extra;
  const ownerId = extra?.ownerId;
  const allowedScopes = extra?.allowedScopes;
  const hasPermission = extra?.[permission] === true;

  if (
    typeof ownerId !== 'string' ||
    !Array.isArray(allowedScopes) ||
    !allowedScopes.every((scope) => typeof scope === 'string') ||
    !allowedScopes.includes(scopeId) ||
    !hasPermission
  ) {
    throw new Error('Access denied');
  }

  return { ownerId, scopeId };
}

export const verifyMcpToken = createTokenVerifier();

