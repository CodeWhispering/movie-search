// Proxy HTTP sem dependências entre a interface e o TMDB.
// - Guarda o token no servidor (o navegador nunca o vê)
// - Valida parâmetros, normaliza respostas, faz cache e limita requisições
// - Em produção, também serve os arquivos do build (dist/)

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative } from 'node:path';
import { createCache, createRateLimiter } from './cache.js';
import { TmdbError } from './tmdb.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json; charset=utf-8',
};

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: https://image.tmdb.org; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'",
};

const TTL = { list: 10 * 60_000, genres: 24 * 60 * 60_000, movie: 60 * 60_000 };

/**
 * @param {object} options
 * @param {ReturnType<import('./tmdb.js').createTmdbClient>|null} options.tmdb  null = token não configurado
 * @param {string|null} [options.staticDir]
 */
export function createMovieServer({ tmdb, staticDir = null, rateLimit = 120, trustProxy = false }) {
  const cache = createCache();
  const limiter = createRateLimiter({ limit: rateLimit });

  function json(res, status, body, extra = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...extra });
    res.end(JSON.stringify(body));
  }

  async function serveStatic(req, res, pathname) {
    if (!staticDir || !['GET', 'HEAD'].includes(req.method)) return false;
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return false;
    }
    let file = join(staticDir, normalize(decoded === '/' ? '/index.html' : decoded));
    const rel = relative(staticDir, file);
    if (rel.startsWith('..') || isAbsolute(rel)) return false; // bloqueia path traversal
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, {
        'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': rel.startsWith('assets') ? 'public, max-age=31536000, immutable' : 'no-cache',
        ...SECURITY_HEADERS,
      });
      res.end(req.method === 'HEAD' ? undefined : body);
      return true;
    } catch {
      return false;
    }
  }

  const routes = [
    [/^\/api\/trending$/, (q) => cache.wrap(`trending:${q.get('page') ?? 1}`, TTL.list, () => tmdb.trending(q.get('page') ?? 1))],
    [/^\/api\/genres$/, () => cache.wrap('genres', TTL.genres, () => tmdb.genres())],
    [
      /^\/api\/discover$/,
      (q) => {
        const params = { genre: q.get('genre') ?? '', sort: q.get('sort') ?? 'popular', page: q.get('page') ?? 1, year: q.get('year') ?? '' };
        return cache.wrap(`discover:${JSON.stringify(params)}`, TTL.list, () => tmdb.discover(params));
      },
    ],
    [
      /^\/api\/search$/,
      (q) => {
        const params = { query: q.get('q') ?? '', page: q.get('page') ?? 1, year: q.get('year') ?? '' };
        const key = `search:${params.query.trim().toLowerCase()}:${params.page}:${params.year}`;
        return cache.wrap(key, TTL.list, () => tmdb.search(params));
      },
    ],
    [/^\/api\/movie\/([^/]+)$/, (q, m) => cache.wrap(`movie:${m[1]}`, TTL.movie, () => tmdb.movie(m[1]))],
  ];

  const server = createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return json(res, 400, { error: 'URL inválida.', code: 'bad_request' });
    }
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      if (req.method !== 'GET') return json(res, 405, { error: 'Método não permitido.', code: 'method_not_allowed' }, { Allow: 'GET' });
      const client = (trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || 'local';
      const allowed = limiter.allow(client);
      if (!allowed.ok) {
        return json(res, 429, { error: 'Muitas requisições. Aguarde um pouco.', code: 'rate_limited' }, { 'Retry-After': String(allowed.retryAfter) });
      }
      if (pathname === '/api/status') return json(res, 200, { configured: Boolean(tmdb), region: tmdb?.region ?? null }, { 'Cache-Control': 'no-store' });
      if (!tmdb) {
        return json(res, 503, { error: 'O servidor ainda não tem um token do TMDB. Veja as instruções na tela.', code: 'not_configured' });
      }
      for (const [pattern, handler] of routes) {
        const match = pattern.exec(pathname);
        if (!match) continue;
        try {
          const body = await handler(url.searchParams, match);
          return json(res, 200, body, { 'Cache-Control': 'public, max-age=300' });
        } catch (error) {
          if (error instanceof TmdbError) return json(res, error.status, { error: error.message, code: error.code });
          console.error('Erro inesperado:', error);
          return json(res, 500, { error: 'Erro interno.', code: 'internal' });
        }
      }
      return json(res, 404, { error: 'Rota não encontrada.', code: 'not_found' });
    }

    if (await serveStatic(req, res, pathname)) return undefined;
    // SPA: rotas de navegação usam hash (#/filme/1), então só a raiz importa.
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
    res.end('Não encontrado');
    return undefined;
  });

  const close = server.close.bind(server);
  server.close = (callback) => {
    server.closeAllConnections?.();
    return close(callback);
  };

  return { server, cache };
}
