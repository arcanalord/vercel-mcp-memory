export const runtime = 'nodejs';

// Public liveness only. Database state, versions, and provider errors stay private.
export async function GET(): Promise<Response> {
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
}
