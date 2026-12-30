import { useCallback, useEffect, useState } from 'react';
import { WATCHLIST_KEY, loadWatchlist, saveWatchlist, toggleSaved, toggleWatched } from '../lib/watchlist.js';

export function useWatchlist() {
  const [list, setList] = useState(() => loadWatchlist());

  // Mantém abas diferentes sincronizadas.
  useEffect(() => {
    const onStorage = (event) => event.key === WATCHLIST_KEY && setList(loadWatchlist());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((fn) => {
    setList((current) => {
      const next = fn(current);
      saveWatchlist(next);
      return next;
    });
  }, []);

  return {
    list,
    has: (id) => list.some((m) => m.id === id),
    toggle: (movie) => update((l) => toggleSaved(l, movie)),
    toggleWatched: (id) => update((l) => toggleWatched(l, id)),
  };
}
