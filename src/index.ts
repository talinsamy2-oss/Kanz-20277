interface D1PreparedStatementLike {
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

interface AssetsFetcherLike {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  DB: D1DatabaseLike;
  ASSETS: AssetsFetcherLike;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/d1/health' && request.method === 'GET') {
      try {
        const row = await env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
        return jsonResponse({
          ok: row?.ok === 1,
          database: 'kanz-db',
          engine: 'cloudflare-d1',
        });
      } catch (err) {
        console.error('D1 health check failed:', err);
        return jsonResponse(
          {
            ok: false,
            error: 'تعذر الاتصال بقاعدة بيانات Cloudflare D1.',
          },
          500
        );
      }
    }

    if (url.pathname === '/api/d1/status' && request.method === 'GET') {
      try {
        const result = await env.DB.prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name"
        ).all<{ name: string }>();
        const tables = (result.results ?? []).map((row) => row.name);
        return jsonResponse({
          ok: true,
          database: 'kanz-db',
          engine: 'cloudflare-d1',
          tableCount: tables.length,
          tables,
        });
      } catch (err) {
        console.error('D1 status check failed:', err);
        return jsonResponse(
          {
            ok: false,
            error: 'تعذر قراءة جداول قاعدة بيانات Cloudflare D1.',
          },
          500
        );
      }
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse(
        {
          ok: false,
          error:
            'مسارات الـ API الكاملة تعمل على خادم Node.js (server.ts + PostgreSQL). تم تفعيل مساري /api/d1/health و/api/d1/status فقط على Cloudflare Worker.',
        },
        501
      );
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404 || request.method !== 'GET') {
      return assetResponse;
    }

    // SPA fallback for client-side routes
    const accept = request.headers.get('accept') || '';
    if (accept.includes('text/html') || !url.pathname.includes('.')) {
      const indexUrl = new URL('/index.html', url.origin);
      return env.ASSETS.fetch(new Request(indexUrl.toString(), request));
    }

    return assetResponse;
  },
};
