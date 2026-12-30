import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carrega dados com cancelamento automático quando a chave muda ou o
 * componente sai da tela (evita respostas antigas sobrescreverem novas).
 */
export function useApi(loader, key) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ data: s.data && s.key === key ? s.data : null, error: null, loading: true, key }));
    loaderRef
      .current(controller.signal)
      .then((data) => !controller.signal.aborted && setState({ data, error: null, loading: false, key }))
      .catch((error) => !controller.signal.aborted && setState({ data: null, error, loading: false, key }));
    return () => controller.abort();
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

/**
 * Lista paginada com "Carregar mais". `loadPage(page, signal)` devolve
 * { page, totalPages, totalResults, results }.
 */
export function usePaged(loadPage, key) {
  const [state, setState] = useState({ items: [], page: 0, totalPages: 0, totalResults: 0, loading: true, error: null });
  const loadRef = useRef(loadPage);
  loadRef.current = loadPage;
  const controllerRef = useRef(null);

  const fetchPage = useCallback(
    (page, reset) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setState((s) => ({ ...(reset ? { items: [], page: 0, totalPages: 0, totalResults: 0 } : s), loading: true, error: null }));
      loadRef
        .current(page, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          setState((s) => {
            const seen = new Set(reset ? [] : s.items.map((m) => m.id));
            const fresh = data.results.filter((m) => !seen.has(m.id));
            return {
              items: reset ? fresh : [...s.items, ...fresh],
              page: data.page,
              totalPages: data.totalPages,
              totalResults: data.totalResults,
              loading: false,
              error: null,
            };
          });
        })
        .catch((error) => !controller.signal.aborted && setState((s) => ({ ...s, loading: false, error })));
    },
    [],
  );

  useEffect(() => {
    fetchPage(1, true);
    return () => controllerRef.current?.abort();
  }, [key, fetchPage]);

  return {
    ...state,
    hasMore: state.page < state.totalPages,
    loadMore: () => fetchPage(state.page + 1, false),
    retry: () => fetchPage(state.page + 1 || 1, state.page === 0),
  };
}
