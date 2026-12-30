import { describe, expect, it, vi } from 'vitest';
import { TmdbError, createTmdbClient, normalizeMovie, pickCertification, pickTrailer, toId, toPage, toQuery, toYear } from '../server/tmdb.js';
import { createFakeTmdb } from './fake-tmdb.js';
import movie598 from './fixtures/tmdb-movie-598.json';

describe('validação', () => {
  it('página, ano, id e busca', () => {
    expect(toPage(undefined)).toBe(1);
    expect(toPage('3')).toBe(3);
    for (const bad of ['0', '501', '1.5', 'abc']) expect(() => toPage(bad)).toThrow(TmdbError);
    expect(toYear('')).toBeNull();
    expect(toYear('2002')).toBe(2002);
    expect(() => toYear('1800')).toThrow(/Ano/);
    expect(() => toYear('3000')).toThrow(/Ano/);
    expect(toId('598')).toBe(598);
    for (const bad of ['0', '-1', '1e3', '598abc', '1234567890']) expect(() => toId(bad)).toThrow(/inválido/);
    expect(toQuery('  cidade   de deus ')).toBe('cidade de deus');
    expect(() => toQuery('  ')).toThrow(/Digite/);
    expect(() => toQuery('x'.repeat(101))).toThrow(/longa/);
  });
});

describe('cliente', () => {
  it('exige credencial', () => {
    expect(() => createTmdbClient({})).toThrow(/TMDB_TOKEN/);
  });

  it('envia o token como Bearer, em pt-BR, e normaliza a página', async () => {
    const fake = createFakeTmdb();
    const tmdb = createTmdbClient({ token: 'token-de-teste', fetchImpl: fake.fetchImpl });
    const page = await tmdb.trending(1);
    const call = fake.calls[0];
    expect(call.url.pathname).toBe('/3/trending/movie/week');
    expect(call.headers.Authorization).toBe('Bearer token-de-teste');
    expect(call.url.searchParams.get('language')).toBe('pt-BR');
    expect(call.url.searchParams.has('api_key')).toBe(false);
    expect(page).toMatchObject({ page: 1, totalPages: 2, totalResults: 14 });
    expect(page.results[0]).toEqual({
      id: 598, title: 'Cidade de Deus', originalTitle: 'Cidade de Deus', releaseDate: '2002-08-30', year: 2002,
      overview: expect.stringContaining('Buscapé'), poster: '/p598.jpg', backdrop: '/bd598.jpg', rating: 8.4, votes: 7900, genreIds: [18, 80],
    });
  });

  it('usa ?api_key= quando só há a chave v3', async () => {
    const fake = createFakeTmdb();
    await createTmdbClient({ apiKey: 'token-de-teste', fetchImpl: fake.fetchImpl }).genres();
    expect(fake.calls[0].url.searchParams.get('api_key')).toBe('token-de-teste');
    expect(fake.calls[0].headers.Authorization).toBeUndefined();
  });

  it('busca e descoberta com parâmetros seguros', async () => {
    const fake = createFakeTmdb();
    const tmdb = createTmdbClient({ token: 'token-de-teste', fetchImpl: fake.fetchImpl });
    const found = await tmdb.search({ query: 'Cidade de Deus', year: '2002' });
    expect(found.results.map((m) => m.title)).toEqual(['Cidade de Deus', 'Cidade de Deus: 10 Anos Depois']);
    expect(found.results[1].poster).toBeNull();
    const s = fake.calls[0].url.searchParams;
    expect(s.get('include_adult')).toBe('false');
    expect(s.get('primary_release_year')).toBe('2002');
    expect(s.get('region')).toBe('BR');

    await tmdb.discover({ genre: '878', sort: 'rating' });
    const d = fake.calls[1].url.searchParams;
    expect(d.get('with_genres')).toBe('878');
    expect(d.get('sort_by')).toBe('vote_average.desc');
    expect(d.get('vote_count.gte')).toBe('300');
    await expect(tmdb.discover({ sort: 'hack' })).rejects.toMatchObject({ status: 400 });
  });

  it('traduz erros do TMDB sem expor detalhes internos', async () => {
    const fake = createFakeTmdb();
    const wrong = createTmdbClient({ token: 'outro', fetchImpl: fake.fetchImpl });
    await expect(wrong.trending()).rejects.toMatchObject({ status: 502, code: 'tmdb_auth' });
    const tmdb = createTmdbClient({ token: 'token-de-teste', fetchImpl: fake.fetchImpl });
    await expect(tmdb.movie(1)).rejects.toMatchObject({ status: 404, code: 'not_found' });
    const limited = createTmdbClient({ token: 't', fetchImpl: async () => new Response('{}', { status: 429 }) });
    await expect(limited.genres()).rejects.toMatchObject({ code: 'rate_limited' });
    const down = createTmdbClient({ token: 't', fetchImpl: async () => { throw new TypeError('x'); } });
    await expect(down.genres()).rejects.toMatchObject({ status: 504 });
    const slow = createTmdbClient({ token: 't', timeoutMs: 10, fetchImpl: (u, { signal }) => new Promise((_, r) => signal.addEventListener('abort', () => r(new Error('a')))) });
    await expect(slow.genres()).rejects.toThrow(/demorou/);
  });
});

describe('detalhes do filme', () => {
  const m = normalizeMovie(movie598);

  it('junta créditos, classificação, trailer e onde assistir', () => {
    expect(m).toMatchObject({
      id: 598,
      runtime: 130,
      certification: '16',
      directors: ['Fernando Meirelles', 'Kátia Lund'],
      writers: ['Bráulio Mantovani'],
      imdbId: 'tt0317248',
      homepage: null,
      genres: [{ id: 18, name: 'Drama' }, { id: 80, name: 'Crime' }],
    });
    expect(m.cast).toHaveLength(8);
    expect(m.cast[0]).toEqual({ id: 8590, name: 'Alexandre Rodrigues', character: 'Buscapé', photo: '/c0.jpg' });
    expect(m.cast[7].photo).toBeNull();
    expect(m.trailer).toEqual({ key: 'exemploPT01', name: 'Cidade de Deus | Trailer', language: 'pt' });
    expect(m.watch.flatrate.map((p) => p.name)).toEqual(['Globoplay', 'Netflix']);
    expect(m.watch.rent).toHaveLength(1);
    expect(m.watch.free).toEqual([]);
    expect(m.watch.link).toContain('themoviedb.org/movie/598');
  });

  it('sem dados do Brasil, sem classificação nem provedores', () => {
    const copy = structuredClone(movie598);
    copy.release_dates.results = copy.release_dates.results.filter((r) => r.iso_3166_1 !== 'BR');
    delete copy['watch/providers'].results.BR;
    const n = normalizeMovie(copy);
    expect(n.certification).toBeNull();
    expect(n.watch).toBeNull();
  });

  it('escolhe classificação e trailer com as regras certas', () => {
    expect(pickCertification({ results: [{ iso_3166_1: 'BR', release_dates: [{ certification: '12', type: 4 }, { certification: '14', type: 3 }] }] })).toBe('14');
    expect(pickCertification({ results: [{ iso_3166_1: 'BR', release_dates: [{ certification: ' ', type: 3 }] }] })).toBeNull();
    expect(pickCertification(undefined)).toBeNull();
    expect(pickTrailer({ results: [{ site: 'Vimeo', key: 'abcdefg', type: 'Trailer' }] })).toBeNull();
    expect(pickTrailer({ results: [{ site: 'YouTube', key: '<script>', type: 'Trailer' }] })).toBeNull();
    expect(pickTrailer({ results: [{ site: 'YouTube', key: 'teaser0001', type: 'Teaser', official: true }] }).key).toBe('teaser0001');
  });

  it('descarta caminhos de imagem e links suspeitos', () => {
    const n = normalizeMovie({ ...movie598, poster_path: 'https://evil.example/x.jpg', homepage: 'javascript:alert(1)', imdb_id: 'x' });
    expect(n.poster).toBeNull();
    expect(n.homepage).toBeNull();
    expect(n.imdbId).toBeNull();
    expect(() => normalizeMovie({})).toThrow(TmdbError);
  });
});
