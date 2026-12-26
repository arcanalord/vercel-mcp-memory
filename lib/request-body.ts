export const MAX_MCP_BODY_BYTES = 64 * 1024;

export type RequestBodyLimitResult =
  | { request: Request; response?: never }
  | { request?: never; response: Response };

function errorResponse(status: 400 | 413, error: 'invalid_request_body' | 'request_too_large'): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      'cache-control': 'no-store',
      'content-type': 'application/json; charset=utf-8',
    },
  });
}

export async function enforceRequestBodyLimit(
  request: Request,
  maxBytes = MAX_MCP_BODY_BYTES,
): Promise<RequestBodyLimitResult> {
  if (request.method !== 'POST' || !request.body) return { request };

  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      return { response: errorResponse(413, 'request_too_large') };
    }
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { response: errorResponse(413, 'request_too_large') };
      }
      chunks.push(value);
    }
  } catch {
    return { response: errorResponse(400, 'invalid_request_body') };
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const headers = new Headers(request.headers);
  headers.delete('content-length');
  return {
    request: new Request(request.url, {
      method: request.method,
      headers,
      body,
      signal: request.signal,
    }),
  };
}
