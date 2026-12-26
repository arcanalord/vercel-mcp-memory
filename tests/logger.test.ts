import assert from 'node:assert/strict';
import test from 'node:test';
import { logger } from '../lib/logger';

test('logger excludes secrets, request text and raw error messages', () => {
  const originalError = console.error;
  let output = '';
  console.error = (message?: unknown) => {
    output = String(message ?? '');
  };

  try {
    logger.error('provider_failed', new Error('private provider response'), {
      token: 'private-bearer-token',
      query: 'private memory text',
      providerStatus: 429,
      textLength: 11,
    });
  } finally {
    console.error = originalError;
  }

  assert.doesNotMatch(output, /private provider response|private-bearer-token|private memory text/);
  const entry = JSON.parse(output) as { context?: Record<string, unknown> };
  assert.deepEqual(entry.context, { providerStatus: 429, textLength: 11 });
});
