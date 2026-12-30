import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMovieServer } from '../server/app.js';
import { createCache, createRateLimiter } from '../server/cache.js';
import { createTmdbClient } from '../server/tmdb.js';
import { createFakeTmdb } from './fake-tmdb.js';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
}

describe('proxy configurado', () => {
  const fake = createFakeTmdb();
  const staticDir = mkdtempSync(join(tmpdir(), 'sessao-'));
  mkdirSync(join(staticDir, 'assets'));
  writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>Sessão</title>');
  writeFileSync(join(staticDir, 'assets', 'app.js'), 'console.log(1)');
  const { server } = createMovieServer({ tmdb: createTmdbClient({ token: 'token-de-teste', fetchImpl: fake.fetchImpl }), staticDir, rateLimit: 1000 });
  let base;
  beforeAll(async () => (base = await listen(server)));
  afterAll(() => new Promise((r) => server.close(r)));

  it('informa que está configurado sem revelar o token', async () => {
    const res = await fetch(`${base}/api/status`);
    const body = await res.json();
    expect(body).toEqual({ configured: true, region: 'BR' });
    expect(JSON.stringify(body)).not.toContain('token-de-teste');
    expect(res.headers.get('content-security-policy')).toContain('https://image.tmdb.org');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('serve dados normalizados e usa cache', async () => {
    const before = fake.calls.length;
    const a = await (await fetch(`${base}/api/trending?page=1`)).json();
    const b = await (await fetch(`${base}/api/trending?page=1`)).json();
    expect(a).toEqual(b);
    expect(a.results[0].title).toBe('Cidade de Deus');
    expect(fake.calls.length).toBe(before + 1);

    const genres = await (await fetch(`${base}/api/genres`)).json();
    expect(genres).toContainEqual({ id: 878, name: 'Ficção científica' });

    const search = await (await fetch(`${base}/api/search?q=${encodeURIComponent('Cidade de Deus')}`)).json();
    expect(search.totalResults).toBe(2);

    const movie = await (await fetch(`${base}/api/movie/598`)).json();
    expect(movie).toMatchObject({ title: 'Cidade de Deus', certification: '16' });
  });

  it('agrupa requisições iguais simultâneas', async () => {
    const before = fake.calls.length;
    await Promise.all([1, 2, 3].map(() => fetch(`${base}/api/discover?genre=18&sort=rating`)));
    expect(fake.calls.length).toBe(before + 1);
  });

  it('valida parâmetros e devolve erros em JSON', async () => {
    const cases = [
      ['/api/search?q=', 400],
      ['/api/search?q=a&page=999', 400],
      ['/api/movie/abc', 400],
      ['/api/movie/1', 404],
      ['/api/discover?sort=x', 400],
      ['/api/nada', 404],
    ];
    for (const [path, status] of cases) {
      const res = await fetch(base + path);
      expect(res.status, path).toBe(status);
      expect((await res.json()).error).toBeTruthy();
    }
    const post = await fetch(`${base}/api/status`, { method: 'POST' });
    expect(post.status).toBe(405);
  });

  it('serve o build e bloqueia path traversal', async () => {
    expect(await (await fetch(`${base}/`)).text()).toContain('Sessão');
    const asset = await fetch(`${base}/assets/app.js`);
    expect(asset.headers.get('cache-control')).toContain('immutable');
    const traversal = await fetch(`${base}/..%2f..%2fetc%2fpasswd`);
    expect(traversal.status).toBe(404);
  });
});

describe('proxy sem token', () => {
  const { server } = createMovieServer({ tmdb: null });
  let base;
  beforeAll(async () => (base = await listen(server)));
  afterAll(() => new Promise((r) => server.close(r)));

  it('avisa que falta configurar e não chama o TMDB', async () => {
    expect(await (await fetch(`${base}/api/status`)).json()).toEqual({ configured: false, region: null });
    const res = await fetch(`${base}/api/trending`);
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('not_configured');
  });
});

describe('limites', () => {
  it('limita requisições por cliente', async () => {
    const { server } = createMovieServer({ tmdb: null, rateLimit: 3 });
    const base = await listen(server);
    const statuses = [];
    for (let i = 0; i < 5; i += 1) statuses.push((await fetch(`${base}/api/status`)).status);
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    await new Promise((r) => server.close(r));
  });

  it('cache expira e respeita o limite de itens', async () => {
    let now = 0;
    const cache = createCache({ maxEntries: 2, now: () => now });
    let loads = 0;
    const load = async () => ++loads;
    await cache.wrap('a', 100, load);
    await cache.wrap('a', 100, load);
    expect(loads).toBe(1);
    now = 200;
    await cache.wrap('a', 100, load);
    expect(loads).toBe(2);
    await cache.wrap('b', 100, load);
    await cache.wrap('c', 100, load);
    expect(cache.size).toBe(2);
    await expect(cache.wrap('erro', 100, async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(await cache.wrap('erro', 100, async () => 'ok')).toBe('ok');
  });

  it('janela deslizante libera depois do tempo', () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => now });
    expect(limiter.allow('x').ok).toBe(true);
    expect(limiter.allow('x').ok).toBe(true);
    expect(limiter.allow('x')).toEqual({ ok: false, retryAfter: 1 });
    expect(limiter.allow('y').ok).toBe(true);
    now = 1001;
    expect(limiter.allow('x').ok).toBe(true);
  });
});
