import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EMBEDDING_TIMEOUT_MS,
  generateEmbedding,
} from '../lib/embeddings';

function validVector(): number[] {
  const vector = Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  vector[0] = 1;
  return vector;
}

test('embedding request is normalized, authenticated and time bounded', async () => {
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;
  const vector = validVector();
  const result = await generateEmbedding(
    '  approved\n memory  ',
    async (input, init) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ data: [{ embedding: vector }] }), { status: 200 });
    },
    'unit-test-api-key',
  );

  assert.equal(capturedUrl, 'https://api.openai.com/v1/embeddings');
  assert.equal(capturedInit?.method, 'POST');
  assert.equal(capturedInit?.signal instanceof AbortSignal, true);
  assert.equal((capturedInit?.signal as AbortSignal).aborted, false);
  assert.equal(JSON.parse(String(capturedInit?.body)).model, EMBEDDING_MODEL);
  assert.equal(JSON.parse(String(capturedInit?.body)).input, 'approved memory');
  assert.equal(EMBEDDING_TIMEOUT_MS, 15000);
  assert.equal(result.length, EMBEDDING_DIMENSIONS);
});

test('embedding response rejects zero, wrong-sized and non-finite vectors', async () => {
  const responses = [
    Array<number>(EMBEDDING_DIMENSIONS).fill(0),
    [1, 2, 3],
    [Number.NaN, ...Array<number>(EMBEDDING_DIMENSIONS - 1).fill(0)],
  ];

  for (const embedding of responses) {
    await assert.rejects(
      generateEmbedding('query', async () => new Response(JSON.stringify({ data: [{ embedding }] })), 'unit-test-api-key'),
      /Embedding response is invalid/,
    );
  }
});

test('provider errors do not expose response bodies', async () => {
  await assert.rejects(
    generateEmbedding('query', async () => new Response('private provider details', { status: 429 }), 'unit-test-api-key'),
    (error: unknown) => error instanceof Error
      && error.message === 'Embedding provider rejected the request'
      && !error.message.includes('private provider details'),
  );
});
