/**
 * Cliente do proxy local (/api). A interface nunca fala direto com o TMDB:
 * o token fica no servidor.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, code = 'network' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiGet(path, { signal, fetchImpl = (...a) => globalThis.fetch(...a) } = {}) {
  let response;
  try {
    response = await fetchImpl(path, { signal, headers: { Accept: 'application/json' } });
  } catch (error) {
    if (signal?.aborted) throw new ApiError('Cancelado.', { code: 'aborted' });
    throw new ApiError('Não foi possível falar com o servidor do app. Ele está rodando?', { code: 'network' });
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* corpo vazio ou HTML */
  }
  if (!response.ok) {
    throw new ApiError(body?.error ?? `Erro ${response.status} no servidor do app.`, { status: response.status, code: body?.code ?? 'http' });
  }
  if (body === null) throw new ApiError('Resposta inesperada do servidor do app.', { status: response.status, code: 'invalid' });
  return body;
}

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)).toString();
  return s ? `?${s}` : '';
};

export const api = {
  status: (opts) => apiGet('/api/status', opts),
  genres: (opts) => apiGet('/api/genres', opts),
  trending: (page = 1, opts) => apiGet(`/api/trending${qs({ page })}`, opts),
  discover: ({ genre, sort, page, year }, opts) => apiGet(`/api/discover${qs({ genre, sort, page, year })}`, opts),
  search: ({ query, page, year }, opts) => apiGet(`/api/search${qs({ q: query, page, year })}`, opts),
  movie: (id, opts) => apiGet(`/api/movie/${encodeURIComponent(id)}`, opts),
};
