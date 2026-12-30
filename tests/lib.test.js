import { describe, expect, it } from 'vitest';
import { certificationInfo, formatDate, formatRating, formatRuntime, formatVotes, imageUrl, joinNames, languageName } from '../src/lib/format.js';
import { buildHash, parseRoute } from '../src/lib/router.js';
import { WATCHLIST_KEY, loadWatchlist, saveWatchlist, sortWatchlist, toggleSaved, toggleWatched } from '../src/lib/watchlist.js';

describe('formatação', () => {
  it('duração, nota, votos e data', () => {
    expect(formatRuntime(130)).toBe('2 h 10 min');
    expect(formatRuntime(120)).toBe('2 h');
    expect(formatRuntime(45)).toBe('45 min');
    expect(formatRuntime(0)).toBeNull();
    expect(formatRating(8.43)).toBe('8,4');
    expect(formatRating(0)).toBeNull();
    expect(formatVotes(1)).toBe('1 voto');
    expect(formatVotes(950)).toBe('950 votos');
    expect(formatVotes(37000)).toMatch(/^37\s?mil votos$/);
    expect(formatDate('2002-08-30')).toBe('30 de agosto de 2002');
    expect(formatDate('')).toBeNull();
  });

  it('classificação indicativa com cores oficiais', () => {
    expect(certificationInfo('16')).toMatchObject({ code: '16', color: '#db2827' });
    expect(certificationInfo('L')).toMatchObject({ label: 'Livre' });
    expect(certificationInfo('AL').code).toBe('L');
    expect(certificationInfo('R')).toBeNull();
  });

  it('imagens, idioma e nomes', () => {
    expect(imageUrl('/p598.jpg', 'w500')).toBe('https://image.tmdb.org/t/p/w500/p598.jpg');
    expect(imageUrl(null)).toBeNull();
    expect(languageName('pt')).toBe('Português');
    expect(languageName('ko')).toBe('Coreano');
    expect(languageName('xx-1')).toBeNull();
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B e C');
  });
});

describe('rotas', () => {
  it('interpreta e monta hashes', () => {
    expect(parseRoute('')).toEqual({ name: 'home' });
    expect(parseRoute('#/busca?q=duna&ano=2024')).toEqual({ name: 'search', query: 'duna', year: 2024 });
    expect(parseRoute('#/busca?q=x&ano=abc').year).toBeNull();
    expect(parseRoute('#/filme/598')).toEqual({ name: 'movie', id: 598 });
    expect(parseRoute('#/filme/abc')).toEqual({ name: 'not-found' });
    expect(parseRoute('#/genero/878?ordem=rating')).toEqual({ name: 'genre', id: 878, sort: 'rating', year: null });
    expect(parseRoute('#/genero/878?ordem=hack').sort).toBe('popular');
    expect(parseRoute('#/lista')).toEqual({ name: 'watchlist' });
    for (const route of [
      { name: 'search', query: 'cidade de deus', year: 2002 },
      { name: 'movie', id: 598 },
      { name: 'genre', id: 18, sort: 'recent', year: null },
      { name: 'watchlist' },
    ]) {
      expect(parseRoute(buildHash(route))).toMatchObject(route);
    }
  });
});

describe('minha lista', () => {
  const movie = { id: 598, title: 'Cidade de Deus', year: 2002, poster: '/p598.jpg', rating: 8.4, overview: 'não é salvo' };

  it('adiciona, remove, marca assistido e ordena', () => {
    let list = toggleSaved([], movie, 10);
    expect(list).toEqual([{ id: 598, title: 'Cidade de Deus', year: 2002, poster: '/p598.jpg', rating: 8.4, addedAt: 10, watched: false }]);
    list = toggleSaved(list, { id: 603, title: 'Matrix', year: 1999 }, 20);
    list = toggleWatched(list, 603);
    expect(sortWatchlist(list).map((m) => m.id)).toEqual([598, 603]);
    expect(toggleSaved(list, movie)).toHaveLength(1);
  });

  it('valida o que vem do localStorage', () => {
    const data = new Map();
    const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    saveWatchlist(toggleSaved([], movie, 1), storage);
    expect(loadWatchlist(storage)).toHaveLength(1);
    data.set(WATCHLIST_KEY, JSON.stringify([{ id: 1, title: 'A', poster: 'https://evil/x.jpg' }, { id: 1 }, { id: -5 }, null]));
    expect(loadWatchlist(storage)).toEqual([{ id: 1, title: 'A', year: null, poster: null, rating: null, addedAt: 0, watched: false }]);
    data.set(WATCHLIST_KEY, '{');
    expect(loadWatchlist(storage)).toEqual([]);
  });
});
