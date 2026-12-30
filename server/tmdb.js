/**
 * Cliente da API do TMDB (v3) usado SOMENTE no servidor: o token nunca vai
 * para o navegador. Aceita o "API Read Access Token" (enviado como Bearer,
 * recomendado) ou a "API Key" v3 (enviada como ?api_key=).
 *
 * As respostas são normalizadas para um formato menor e estável, que é o
 * que a interface recebe.
 *
 * Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.
 */

export const TMDB_API = 'https://api.themoviedb.org/3';
export const MAX_PAGE = 500; // o TMDB não devolve páginas além da 500

export class TmdbError extends Error {
  /**
   * @param {string} message mensagem segura para o cliente
   * @param {number} status status HTTP que o proxy deve devolver
   * @param {string} code
   */
  constructor(message, status, code) {
    super(message);
    this.name = 'TmdbError';
    this.status = status;
    this.code = code;
  }
}

export const SORTS = {
  popular: { sort_by: 'popularity.desc' },
  rating: { sort_by: 'vote_average.desc', 'vote_count.gte': '300' },
  recent: { sort_by: 'primary_release_date.desc', 'vote_count.gte': '20' },
};

// ---------------------------------------------------------------- validação

export function toPage(value) {
  if (value === undefined || value === null || value === '') return 1;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PAGE) throw new TmdbError(`Página inválida (use 1 a ${MAX_PAGE}).`, 400, 'bad_request');
  return n;
}

export function toYear(value, now = new Date()) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1874 || n > now.getFullYear() + 5) throw new TmdbError('Ano inválido.', 400, 'bad_request');
  return n;
}

export function toId(value) {
  const n = Number(value);
  if (!/^\d{1,9}$/.test(String(value)) || !Number.isInteger(n) || n < 1) throw new TmdbError('Identificador de filme inválido.', 400, 'bad_request');
  return n;
}

export function toQuery(value) {
  const q = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (q.length < 1) throw new TmdbError('Digite o nome de um filme.', 400, 'bad_request');
  if (q.length > 100) throw new TmdbError('Busca longa demais (máximo de 100 caracteres).', 400, 'bad_request');
  return q;
}

// ---------------------------------------------------------------- normalização

const str = (v) => (typeof v === 'string' ? v : '');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const path = (v) => (typeof v === 'string' && /^\/[\w.-]+$/.test(v) ? v : null);

export function normalizeListItem(raw) {
  if (!raw || !Number.isInteger(raw.id)) return null;
  const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(raw.release_date) ? raw.release_date : '';
  return {
    id: raw.id,
    title: str(raw.title) || str(raw.original_title) || 'Sem título',
    originalTitle: str(raw.original_title),
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    overview: str(raw.overview),
    poster: path(raw.poster_path),
    backdrop: path(raw.backdrop_path),
    rating: num(raw.vote_average),
    votes: num(raw.vote_count) ?? 0,
    genreIds: Array.isArray(raw.genre_ids) ? raw.genre_ids.filter(Number.isInteger) : [],
  };
}

export function normalizePage(raw) {
  if (!raw || !Array.isArray(raw.results)) throw new TmdbError('Resposta inesperada do TMDB.', 502, 'bad_gateway');
  return {
    page: num(raw.page) ?? 1,
    totalPages: Math.min(num(raw.total_pages) ?? 1, MAX_PAGE),
    totalResults: num(raw.total_results) ?? raw.results.length,
    results: raw.results.map(normalizeListItem).filter(Boolean),
  };
}

function providers(list) {
  return (Array.isArray(list) ? list : [])
    .filter((p) => Number.isInteger(p.provider_id) && str(p.provider_name))
    .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))
    .map((p) => ({ id: p.provider_id, name: p.provider_name, logo: path(p.logo_path) }));
}

/** Classificação indicativa do país: prefere o lançamento em cinema (tipo 3). */
export function pickCertification(releaseDates, region = 'BR') {
  const country = releaseDates?.results?.find((r) => r.iso_3166_1 === region);
  const dates = (country?.release_dates ?? []).filter((d) => str(d.certification).trim());
  if (!dates.length) return null;
  const preferred = dates.find((d) => d.type === 3) ?? dates[0];
  return preferred.certification.trim();
}

/** Trailer no YouTube: oficial em português > oficial > qualquer trailer > teaser. */
export function pickTrailer(videos) {
  const list = (videos?.results ?? []).filter((v) => v.site === 'YouTube' && /^[\w-]{6,20}$/.test(v.key ?? ''));
  const score = (v) => (v.type === 'Trailer' ? 4 : v.type === 'Teaser' ? 1 : 0) + (v.official ? 2 : 0) + (v.iso_639_1 === 'pt' ? 3 : 0);
  const best = list.filter((v) => ['Trailer', 'Teaser'].includes(v.type)).sort((a, b) => score(b) - score(a))[0];
  return best ? { key: best.key, name: str(best.name), language: str(best.iso_639_1) } : null;
}

export function normalizeMovie(raw, region = 'BR') {
  if (!raw || !Number.isInteger(raw.id)) throw new TmdbError('Resposta inesperada do TMDB.', 502, 'bad_gateway');
  const base = normalizeListItem({ ...raw, genre_ids: [] });
  const crew = raw.credits?.crew ?? [];
  const names = (jobs) => [...new Set(crew.filter((c) => jobs.includes(c.job)).map((c) => str(c.name)).filter(Boolean))];
  const watch = raw['watch/providers']?.results?.[region];
  return {
    ...base,
    tagline: str(raw.tagline),
    runtime: num(raw.runtime) || null,
    status: str(raw.status),
    genres: (raw.genres ?? []).filter((g) => Number.isInteger(g.id)).map((g) => ({ id: g.id, name: str(g.name) })),
    imdbId: /^tt\d+$/.test(raw.imdb_id ?? '') ? raw.imdb_id : null,
    homepage: /^https?:\/\//.test(raw.homepage ?? '') ? raw.homepage : null,
    originalLanguage: str(raw.original_language),
    certification: pickCertification(raw.release_dates, region),
    directors: names(['Director']),
    writers: names(['Screenplay', 'Writer']).slice(0, 4),
    cast: (raw.credits?.cast ?? [])
      .filter((c) => Number.isInteger(c.id))
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 12)
      .map((c) => ({ id: c.id, name: str(c.name), character: str(c.character), photo: path(c.profile_path) })),
    trailer: pickTrailer(raw.videos),
    watch: watch
      ? {
          link: /^https:\/\/www\.themoviedb\.org\//.test(watch.link ?? '') ? watch.link : null,
          flatrate: providers(watch.flatrate),
          free: providers(watch.free),
          ads: providers(watch.ads),
          rent: providers(watch.rent),
          buy: providers(watch.buy),
        }
      : null,
  };
}

// ---------------------------------------------------------------- cliente

export function createTmdbClient({
  token = '',
  apiKey = '',
  fetchImpl = (...args) => globalThis.fetch(...args),
  baseUrl = TMDB_API,
  timeoutMs = 8000,
  language = 'pt-BR',
  region = 'BR',
} = {}) {
  if (!token && !apiKey) throw new Error('Defina TMDB_TOKEN (recomendado) ou TMDB_API_KEY.');

  async function request(pathname, params = {}) {
    const url = new URL(baseUrl + pathname);
    for (const [k, v] of Object.entries({ language, ...params })) if (v !== null && v !== undefined && v !== '') url.searchParams.set(k, String(v));
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    else url.searchParams.set('api_key', apiKey);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url.toString(), { headers, signal: controller.signal });
    } catch {
      throw new TmdbError(
        controller.signal.aborted ? 'O TMDB demorou demais para responder.' : 'Não foi possível falar com o TMDB.',
        504,
        'upstream_unavailable',
      );
    } finally {
      clearTimeout(timer);
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      /* corpo não JSON */
    }
    if (response.ok && body) return body;
    // Erros do TMDB: { success: false, status_code, status_message }
    if (response.status === 401) throw new TmdbError('O token do TMDB foi recusado. Confira TMDB_TOKEN no arquivo .env.', 502, 'tmdb_auth');
    if (response.status === 404) throw new TmdbError('Filme não encontrado.', 404, 'not_found');
    if (response.status === 429) throw new TmdbError('Muitas consultas ao TMDB. Tente de novo em alguns segundos.', 503, 'rate_limited');
    throw new TmdbError(`O TMDB respondeu com erro ${response.status}.`, 502, 'bad_gateway');
  }

  return {
    region,
    async trending(page = 1) {
      return normalizePage(await request('/trending/movie/week', { page: toPage(page) }));
    },
    async genres() {
      const body = await request('/genre/movie/list');
      return (body.genres ?? []).filter((g) => Number.isInteger(g.id) && str(g.name)).map((g) => ({ id: g.id, name: g.name }));
    },
    async discover({ genre, sort = 'popular', page = 1, year } = {}) {
      if (!SORTS[sort]) throw new TmdbError('Ordenação inválida.', 400, 'bad_request');
      const genreId = genre === undefined || genre === '' ? null : toId(genre);
      const y = toYear(year);
      return normalizePage(
        await request('/discover/movie', {
          ...SORTS[sort],
          with_genres: genreId,
          primary_release_year: y,
          'primary_release_date.lte': sort === 'recent' ? new Date().toISOString().slice(0, 10) : null,
          include_adult: 'false',
          region,
          page: toPage(page),
        }),
      );
    },
    async search({ query, page = 1, year } = {}) {
      return normalizePage(
        await request('/search/movie', { query: toQuery(query), page: toPage(page), primary_release_year: toYear(year), include_adult: 'false', region }),
      );
    },
    async movie(id) {
      const body = await request(`/movie/${toId(id)}`, {
        append_to_response: 'credits,videos,release_dates,watch/providers',
        include_video_language: 'pt,en,null',
      });
      return normalizeMovie(body, region);
    },
  };
}
