import { z } from 'zod';
import type { Memory, MemorySearchResult } from './types';

export const MAX_MEMORY_RESPONSE_BYTES = 160 * 1024;

const MemoryOutputRecordSchema = z.object({
  id: z.string().uuid(),
  scopeId: z.string().min(1).max(128),
  content: z.string().max(10000),
  category: z.string().nullable(),
  sourceRef: z.string().max(2048).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  similarity: z.number().finite().min(0).max(1).optional(),
});

export const MemoryCollectionOutputSchema = z.object({
  memories: z.array(MemoryOutputRecordSchema),
  truncated: z.boolean(),
  nextOffset: z.number().int().nonnegative().nullable(),
});

type MemoryOutputRecord = z.infer<typeof MemoryOutputRecordSchema>;
type MemoryCollectionOutput = z.infer<typeof MemoryCollectionOutputSchema>;

export interface FormattedMemoryCollection {
  text: string;
  structuredContent: MemoryCollectionOutput;
}

function toOutputRecord(memory: Memory | MemorySearchResult): MemoryOutputRecord {
  const record: MemoryOutputRecord = {
    id: memory.id,
    scopeId: memory.scopeId,
    content: memory.content,
    category: memory.category,
    sourceRef: memory.sourceRef,
    createdAt: memory.createdAt.toISOString(),
    updatedAt: memory.updatedAt.toISOString(),
  };
  if ('similarity' in memory) record.similarity = memory.similarity;
  return record;
}

function renderRecord(record: MemoryOutputRecord, index: number): string {
  const similarity = record.similarity === undefined
    ? ''
    : `[${(record.similarity * 100).toFixed(1)}%] `;
  return [
    `${index + 1}. ${similarity}${record.content}`,
    `ID: ${record.id}`,
    `Scope: ${record.scopeId}`,
    `Category: ${record.category ?? 'none'} · Source: ${record.sourceRef ?? 'none'}`,
    `Created: ${record.createdAt} · Updated: ${record.updatedAt}`,
  ].join('\n');
}

function serializedBytes(structuredContent: MemoryCollectionOutput, text: string): number {
  return Buffer.byteLength(JSON.stringify({
    structuredContent,
    content: [{ type: 'text', text }],
  }), 'utf8');
}

function buildText(records: MemoryOutputRecord[], truncated: boolean, nextOffset: number | null): string {
  let text = records.length > 0
    ? records.map(renderRecord).join('\n\n')
    : 'No memories found.';
  if (truncated) {
    text += nextOffset === null
      ? '\n\nOutput limit reached. Narrow the search or request fewer results.'
      : `\n\nOutput limit reached. Continue list_memories with offset ${nextOffset}.`;
  }
  return text;
}

export function formatMemoryCollection(
  items: Array<Memory | MemorySearchResult>,
  options: { kind: 'search' | 'list'; offset?: number },
): FormattedMemoryCollection {
  const records: MemoryOutputRecord[] = [];
  let truncated = false;

  for (const item of items) {
    const candidateRecords = [...records, toOutputRecord(item)];
    const candidate: MemoryCollectionOutput = {
      memories: candidateRecords,
      truncated: false,
      nextOffset: null,
    };
    if (serializedBytes(candidate, buildText(candidateRecords, false, null)) > MAX_MEMORY_RESPONSE_BYTES - 256) {
      truncated = true;
      break;
    }
    records.push(candidateRecords[candidateRecords.length - 1]);
  }

  if (records.length < items.length) truncated = true;

  while (true) {
    const nextOffset = truncated && options.kind === 'list' && records.length > 0
      ? (options.offset ?? 0) + records.length
      : null;
    const structuredContent: MemoryCollectionOutput = { memories: records, truncated, nextOffset };
    const text = buildText(records, truncated, nextOffset);
    if (serializedBytes(structuredContent, text) <= MAX_MEMORY_RESPONSE_BYTES || records.length === 0) {
      return { text, structuredContent };
    }
    records.pop();
    truncated = true;
  }
}
