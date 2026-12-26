import { z } from 'zod';

const ScopeSchema = z
  .string()
  .trim()
  .min(1, 'scope is required')
  .max(128, 'scope is too long')
  .regex(/^[\p{L}\p{N}._:-]+$/u, 'scope contains unsupported characters');

const MetadataSchema = z
  .record(z.string(), z.unknown())
  .refine((value) => {
    try {
      return Buffer.byteLength(JSON.stringify(value), 'utf8') <= 4096;
    } catch {
      return false;
    }
  }, 'metadata is too large');

const CommonReadFields = {
  scope: ScopeSchema,
  category: z.string().trim().min(1).max(100).optional(),
};

export const AddMemorySchema = z
  .object({
    ...CommonReadFields,
    content: z.string().trim().min(1, 'content cannot be empty').max(10000, 'content is too long'),
    sourceRef: z.string().trim().max(2048).optional(),
    metadata: MetadataSchema.optional(),
  })
  .strict();

export const SearchMemorySchema = z
  .object({
    ...CommonReadFields,
    query: z.string().trim().min(1, 'query cannot be empty').max(1000, 'query is too long'),
    limit: z.number().int().min(1).max(50).optional().default(10),
    threshold: z.number().min(0).max(1).optional().default(0.5),
  })
  .strict();

export const ListMemoriesSchema = z
  .object({
    ...CommonReadFields,
    limit: z.number().int().min(1).max(100).optional().default(50),
    offset: z.number().int().min(0).max(100000).optional().default(0),
  })
  .strict();

export const DeleteMemorySchema = z
  .object({
    scope: ScopeSchema,
    id: z.string().uuid('invalid memory ID'),
  })
  .strict();

export const MemoryStatsSchema = z.object({ scope: ScopeSchema }).strict();

export type AddMemoryArgs = z.infer<typeof AddMemorySchema>;
export type SearchMemoryArgs = z.infer<typeof SearchMemorySchema>;
export type ListMemoriesArgs = z.infer<typeof ListMemoriesSchema>;
export type DeleteMemoryArgs = z.infer<typeof DeleteMemorySchema>;
export type MemoryStatsArgs = z.infer<typeof MemoryStatsSchema>;

