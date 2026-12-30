/** "Minha lista": filmes salvos no navegador, com marcação de assistido. */
export const WATCHLIST_KEY = 'sessao:watchlist:v1';
export const WATCHLIST_LIMIT = 500;

const path = (v) => (typeof v === 'string' && /^\/[\w.-]+$/.test(v) ? v : null);

export function sanitizeItem(raw) {
  if (!raw || !Number.isInteger(raw.id) || raw.id < 1) return null;
  return {
    id: raw.id,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.slice(0, 200) : 'Sem título',
    year: Number.isInteger(raw.year) ? raw.year : null,
    poster: path(raw.poster),
    rating: typeof raw.rating === 'number' && Number.isFinite(raw.rating) ? raw.rating : null,
    addedAt: Number.isFinite(raw.addedAt) ? raw.addedAt : 0,
    watched: raw.watched === true,
  };
}

export function loadWatchlist(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(WATCHLIST_KEY) ?? '[]');
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    return list.map(sanitizeItem).filter((m) => m && !seen.has(m.id) && seen.add(m.id)).slice(0, WATCHLIST_LIMIT);
  } catch {
    return [];
  }
}

export function saveWatchlist(list, storage = globalThis.localStorage) {
  try {
    storage?.setItem(WATCHLIST_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function toggleSaved(list, movie, now = Date.now()) {
  if (list.some((m) => m.id === movie.id)) return list.filter((m) => m.id !== movie.id);
  const item = sanitizeItem({ ...movie, addedAt: now, watched: false });
  return item ? [item, ...list].slice(0, WATCHLIST_LIMIT) : list;
}

export function toggleWatched(list, id) {
  return list.map((m) => (m.id === id ? { ...m, watched: !m.watched } : m));
}

/** Pendentes primeiro (mais recentes no topo), assistidos no fim. */
export function sortWatchlist(list) {
  return [...list].sort((a, b) => Number(a.watched) - Number(b.watched) || b.addedAt - a.addedAt);
}
