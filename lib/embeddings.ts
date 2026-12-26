import { logger } from './logger';

export const EMBEDDING_MODEL = 'text-embedding-3-small';
export const EMBEDDING_DIMENSIONS = 1536;
export const EMBEDDING_TIMEOUT_MS = 15000;

type Fetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function parseEmbedding(payload: unknown): number[] | undefined {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) return undefined;
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data) || !data[0] || typeof data[0] !== 'object' || !('embedding' in data[0])) {
    return undefined;
  }

  const embedding = (data[0] as { embedding?: unknown }).embedding;
  if (
    !Array.isArray(embedding) ||
    embedding.length !== EMBEDDING_DIMENSIONS ||
    !embedding.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    return undefined;
  }

  const normSquared = embedding.reduce((sum, value) => sum + value * value, 0);
  if (!Number.isFinite(normSquared) || normSquared <= 0) return undefined;

  return embedding;
}

export async function generateEmbedding(
  text: string,
  fetcher: Fetcher = fetch,
  apiKey: string | undefined = process.env.OPENAI_API_KEY,
): Promise<number[]> {
  if (!apiKey) {
    logger.error('embedding_key_missing');
    throw new Error('Embedding service unavailable');
  }

  try {
    const response = await fetcher('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: EMBEDDING_MODEL, input: normalizeText(text) }),
      signal: AbortSignal.timeout(EMBEDDING_TIMEOUT_MS),
    });

    if (!response.ok) {
      logger.error('embedding_provider_rejected', undefined, {
        providerStatus: response.status,
        textLength: text.length,
      });
      throw new Error('Embedding provider rejected the request');
    }

    const embedding = parseEmbedding(await response.json());
    if (!embedding) {
      logger.error('embedding_response_invalid', undefined, { textLength: text.length });
      throw new Error('Embedding response is invalid');
    }

    return embedding;
  } catch (error) {
    if (error instanceof Error && error.message === 'Embedding provider rejected the request') throw error;
    if (error instanceof Error && error.message === 'Embedding response is invalid') throw error;
    logger.error('embedding_provider_failed', error, { textLength: text.length });
    throw new Error('Embedding service unavailable');
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Vectors must have the same length');
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!Number.isFinite(normA) || !Number.isFinite(normB) || normA <= 0 || normB <= 0) {
    throw new Error('Vectors must have a finite non-zero norm');
  }
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

