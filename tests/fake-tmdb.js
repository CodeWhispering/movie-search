/**
 * fetch falso que imita a API do TMDB a partir das fixtures.
 * Usado pelos testes do servidor e pelo roteiro de capturas de tela
 * (o ambiente de testes não tem acesso à internet).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const load = (name) => readFileSync(join(dir, name), 'utf8');

export function createFakeTmdb({ token = 'token-de-teste' } = {}) {
  const calls = [];
  async function fetchImpl(url, init = {}) {
    const u = new URL(url);
    calls.push({ url: u, headers: init.headers ?? {} });
    const auth = init.headers?.Authorization;
    if (auth !== `Bearer ${token}` && u.searchParams.get('api_key') !== token) {
      return new Response(load('tmdb-401.json'), { status: 401 });
    }
    const p = u.pathname.replace(/^\/3/, '');
    const page = u.searchParams.get('page') ?? '1';
    if (p === '/trending/movie/week') return new Response(load(page === '2' ? 'tmdb-trending-2.json' : 'tmdb-trending-1.json'));
    if (p === '/genre/movie/list') return new Response(load('tmdb-genres.json'));
    if (p === '/discover/movie') return new Response(load('tmdb-trending-1.json'));
    if (p === '/search/movie') {
      const q = (u.searchParams.get('query') ?? '').toLowerCase();
      return new Response(load(q.includes('cidade') ? 'tmdb-search-cidade.json' : 'tmdb-search-empty.json'));
    }
    if (p === '/movie/598') return new Response(load('tmdb-movie-598.json'));
    return new Response(load('tmdb-404.json'), { status: 404 });
  }
  return { fetchImpl, calls };
}
