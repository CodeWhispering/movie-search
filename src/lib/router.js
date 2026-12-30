/**
 * Rotas por hash (funcionam em qualquer hospedagem estática, sem configurar o servidor):
 *   #/                       início (em alta)
 *   #/busca?q=duna&ano=2021  busca
 *   #/genero/878?ordem=...   descobrir por gênero
 *   #/filme/438631           detalhes
 *   #/lista                  minha lista
 */
export const SORT_LABELS = { popular: 'Mais populares', rating: 'Mais bem avaliados', recent: 'Lançamentos recentes' };

export function parseRoute(hash) {
  const raw = String(hash ?? '').replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const params = new URLSearchParams(queryPart);
  const parts = pathPart.split('/').filter(Boolean);
  const year = /^\d{4}$/.test(params.get('ano') ?? '') ? Number(params.get('ano')) : null;

  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'busca') return { name: 'search', query: (params.get('q') ?? '').trim(), year };
  if (parts[0] === 'filme' && /^\d{1,9}$/.test(parts[1] ?? '')) return { name: 'movie', id: Number(parts[1]) };
  if (parts[0] === 'genero' && /^\d{1,9}$/.test(parts[1] ?? '')) {
    const sort = params.get('ordem');
    return { name: 'genre', id: Number(parts[1]), sort: SORT_LABELS[sort] ? sort : 'popular', year };
  }
  if (parts[0] === 'lista') return { name: 'watchlist' };
  return { name: 'not-found' };
}

export function buildHash(route) {
  switch (route.name) {
    case 'search': {
      const p = new URLSearchParams({ q: route.query ?? '' });
      if (route.year) p.set('ano', String(route.year));
      return `#/busca?${p}`;
    }
    case 'movie':
      return `#/filme/${route.id}`;
    case 'genre': {
      const p = new URLSearchParams();
      if (route.sort && route.sort !== 'popular') p.set('ordem', route.sort);
      if (route.year) p.set('ano', String(route.year));
      const s = p.toString();
      return `#/genero/${route.id}${s ? `?${s}` : ''}`;
    }
    case 'watchlist':
      return '#/lista';
    default:
      return '#/';
  }
}
