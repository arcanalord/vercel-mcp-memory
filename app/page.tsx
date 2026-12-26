import Link from 'next/link';

export default function Home() {
  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: '760px', margin: '0 auto', padding: '2rem' }}>
      <h1>Vercel MCP Memory</h1>
      <p>Scoped MCP memory service with Supabase Postgres and semantic search.</p>
      <h2>Endpoints</h2>
      <ul>
        <li><Link href="/api/health"><code>/api/health</code></Link> — public liveness only</li>
        <li><code>/api/mcp</code> — authenticated Streamable HTTP MCP endpoint</li>
      </ul>
      <p>Setup, token configuration, scope rules, and database migration instructions are in the repository README.</p>
    </main>
  );
}
