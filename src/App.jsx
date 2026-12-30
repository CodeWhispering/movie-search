import { useEffect, useRef, useState } from 'react';
import { api } from './lib/api.js';
import { imageUrl } from './lib/format.js';
import { SORT_LABELS, buildHash } from './lib/router.js';
import { sortWatchlist } from './lib/watchlist.js';
import { useApi, usePaged } from './hooks/useApi.js';
import { navigate, useHashRoute } from './hooks/useHashRoute.js';
import { useWatchlist } from './hooks/useWatchlist.js';
import { MovieDetail } from './components/MovieDetail.jsx';
import { Setup } from './components/Setup.jsx';
import { ErrorState, PagedGrid, Poster, Rating } from './components/Shared.jsx';

// ---------------------------------------------------------------- cabeçalho

function SearchBox({ route }) {
  const [value, setValue] = useState(route.name === 'search' ? route.query : '');
  const timer = useRef(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (route.name === 'search') setValue(route.query);
  }, [route]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === '/' && !event.target.closest?.('input, textarea, select')) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const go = (text, replace) => {
    const query = text.trim();
    if (!query) return;
    navigate(buildHash({ name: 'search', query, year: route.name === 'search' ? route.year : null }), { replace });
  };

  return (
    <form
      className="search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        clearTimeout(timer.current);
        go(value, route.name === 'search');
      }}
    >
      <label htmlFor="search" className="visually-hidden">
        Buscar filmes
      </label>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4.5 4.5" />
      </svg>
      <input
        id="search"
        ref={inputRef}
        type="search"
        value={value}
        maxLength={100}
        autoComplete="off"
        placeholder="Buscar filme…"
        onChange={(event) => {
          const text = event.target.value;
          setValue(text);
          clearTimeout(timer.current);
          // Busca enquanto digita (sem encher o histórico do navegador).
          if (text.trim().length >= 2) timer.current = setTimeout(() => go(text, route.name === 'search'), 450);
        }}
      />
    </form>
  );
}

function Header({ route, count }) {
  return (
    <header className="top">
      <a href="#/" className="brand" aria-label="Sessão — início">
        <span className="brand__mark" aria-hidden="true" />
        Sessão
      </a>
      <SearchBox route={route} />
      <nav className="top__nav" aria-label="Principal">
        <a href="#/" aria-current={route.name === 'home' ? 'page' : undefined}>
          Em alta
        </a>
        <a href="#/lista" aria-current={route.name === 'watchlist' ? 'page' : undefined}>
          Minha lista{count > 0 && <span className="count">{count}</span>}
        </a>
      </nav>
    </header>
  );
}

// ---------------------------------------------------------------- telas

function GenreBar({ genres, active }) {
  if (!genres?.length) return null;
  return (
    <nav className="genres" aria-label="Gêneros">
      {genres.map((g) => (
        <a key={g.id} href={buildHash({ name: 'genre', id: g.id })} aria-current={active === g.id ? 'page' : undefined}>
          {g.name}
        </a>
      ))}
    </nav>
  );
}

function Home({ watchlist, genres }) {
  const paged = usePaged((page, signal) => api.trending(page, { signal }), 'trending');
  const top = paged.items[0];
  useEffect(() => {
    document.title = 'Sessão — buscador de filmes';
  }, []);
  return (
    <>
      {top && (
        <section className="hero" style={top.backdrop ? { '--backdrop': `url("${imageUrl(top.backdrop, 'w1280')}")` } : undefined}>
          <div className="hero__inner">
            <p className="eyebrow">Em alta esta semana</p>
            <h1 className="hero__title">{top.title}</h1>
            <p className="hero__meta">
              {top.year} <Rating value={top.rating} votes={top.votes} />
            </p>
            {top.overview && <p className="hero__overview">{top.overview}</p>}
            <a className="btn btn--primary" href={`#/filme/${top.id}`}>
              Ver detalhes
            </a>
          </div>
        </section>
      )}
      <GenreBar genres={genres} />
      <section aria-labelledby="trending-title">
        <h2 className="section-title" id="trending-title">
          Em alta na semana
        </h2>
        <PagedGrid paged={paged} watchlist={watchlist} label="Filmes em alta" empty="Nenhum filme em alta agora." />
      </section>
    </>
  );
}

function YearFilter({ route }) {
  return (
    <label className="filter">
      <span>Ano</span>
      <input
        type="number"
        inputMode="numeric"
        min="1874"
        max={new Date().getFullYear() + 5}
        placeholder="qualquer"
        defaultValue={route.year ?? ''}
        key={`${route.name}:${route.query ?? route.id}:${route.year}`}
        onChange={(event) => {
          const v = event.target.value;
          if (v === '' || /^\d{4}$/.test(v)) navigate(buildHash({ ...route, year: v ? Number(v) : null }), { replace: true });
        }}
      />
    </label>
  );
}

function SearchView({ route, watchlist }) {
  const key = `search:${route.query}:${route.year ?? ''}`;
  const paged = usePaged(
    (page, signal) => (route.query ? api.search({ query: route.query, page, year: route.year }, { signal }) : Promise.resolve({ page: 1, totalPages: 0, totalResults: 0, results: [] })),
    key,
  );
  useEffect(() => {
    document.title = route.query ? `“${route.query}” — Sessão` : 'Busca — Sessão';
  }, [route.query]);
  return (
    <section aria-labelledby="search-title">
      <div className="toolbar">
        <h1 className="section-title" id="search-title">
          {route.query ? <>Resultados para “{route.query}”</> : 'Busca'}
        </h1>
        <YearFilter route={route} />
      </div>
      {route.query && !paged.loading && paged.totalResults > 0 && (
        <p className="muted count-line" aria-live="polite">
          {paged.totalResults.toLocaleString('pt-BR')} {paged.totalResults === 1 ? 'filme encontrado' : 'filmes encontrados'}
        </p>
      )}
      {route.query ? (
        <PagedGrid
          paged={paged}
          watchlist={watchlist}
          label="Resultados da busca"
          empty={<>Nenhum filme encontrado para “{route.query}”{route.year ? ` em ${route.year}` : ''}. Confira a grafia ou tente o título original.</>}
        />
      ) : (
        <div className="state">Digite o nome de um filme na busca acima.</div>
      )}
    </section>
  );
}

function GenreView({ route, watchlist, genres }) {
  const genre = genres?.find((g) => g.id === route.id);
  const paged = usePaged(
    (page, signal) => api.discover({ genre: route.id, sort: route.sort, page, year: route.year }, { signal }),
    `genre:${route.id}:${route.sort}:${route.year ?? ''}`,
  );
  useEffect(() => {
    if (genre) document.title = `${genre.name} — Sessão`;
  }, [genre]);
  return (
    <>
      <GenreBar genres={genres} active={route.id} />
      <section aria-labelledby="genre-title">
        <div className="toolbar">
          <h1 className="section-title" id="genre-title">
            {genre?.name ?? 'Gênero'}
          </h1>
          <label className="filter">
            <span>Ordenar</span>
            <select value={route.sort} onChange={(event) => navigate(buildHash({ ...route, sort: event.target.value }), { replace: true })}>
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <YearFilter route={route} />
        </div>
        <PagedGrid paged={paged} watchlist={watchlist} label={`Filmes de ${genre?.name ?? 'gênero'}`} empty="Nenhum filme com esses filtros." />
      </section>
    </>
  );
}

function WatchlistView({ watchlist }) {
  const items = sortWatchlist(watchlist.list);
  const pending = items.filter((m) => !m.watched).length;
  useEffect(() => {
    document.title = 'Minha lista — Sessão';
  }, []);
  return (
    <section aria-labelledby="list-title">
      <div className="toolbar">
        <h1 className="section-title" id="list-title">
          Minha lista
        </h1>
        {items.length > 0 && (
          <p className="muted">
            {pending} para assistir · {items.length - pending} assistidos
          </p>
        )}
      </div>
      {items.length === 0 ? (
        <div className="state">
          Sua lista está vazia. Use o botão <strong>+</strong> nos filmes para guardar o que quer assistir. Ela fica salva neste navegador.
        </div>
      ) : (
        <ul className="watchlist">
          {items.map((m) => (
            <li key={m.id} className={m.watched ? 'is-watched' : ''}>
              <a href={`#/filme/${m.id}`} className="watchlist__link">
                <Poster path={m.poster} title={m.title} size="w185" />
                <span>
                  <span className="watchlist__title">{m.title}</span>
                  <span className="muted">{m.year ?? ''}</span>
                </span>
              </a>
              <label className="check">
                <input type="checkbox" checked={m.watched} onChange={() => watchlist.toggleWatched(m.id)} />
                Assistido
              </label>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => watchlist.toggle(m)} aria-label={`Remover ${m.title}`}>
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- app

export default function App() {
  const route = useHashRoute();
  const watchlist = useWatchlist();
  const status = useApi((signal) => api.status({ signal }), 'status');
  const configured = status.data?.configured === true;
  const genresState = useApi((signal) => (configured ? api.genres({ signal }) : Promise.resolve([])), `genres:${configured}`);
  const genres = genresState.data ?? [];

  let content;
  if (status.loading) content = <p className="muted page-loading">Conectando ao servidor…</p>;
  else if (status.error) content = <ErrorState error={status.error} onRetry={status.reload} title="Servidor do app indisponível" />;
  else if (!configured) content = <Setup />;
  else if (route.name === 'movie') content = <MovieDetail id={route.id} watchlist={watchlist} />;
  else if (route.name === 'search') content = <SearchView route={route} watchlist={watchlist} />;
  else if (route.name === 'genre') content = <GenreView route={route} watchlist={watchlist} genres={genres} />;
  else if (route.name === 'watchlist') content = <WatchlistView watchlist={watchlist} />;
  else if (route.name === 'home') content = <Home watchlist={watchlist} genres={genres} />;
  else content = <div className="state">Página não encontrada. <a href="#/">Voltar ao início</a></div>;

  return (
    <div className="app" data-configured={status.loading ? 'unknown' : String(configured)}>
      <Header route={route} count={watchlist.list.filter((m) => !m.watched).length} />
      <main className="main">{content}</main>
      <footer className="foot">
        <p className="foot__tmdb">
          <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="tmdb-mark">
            TMDB
          </a>
          Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.
        </p>
        <p>
          Disponibilidade em streaming: JustWatch · Projeto de portfólio ·{' '}
          <a href="https://github.com/CodeWhispering/movie-search" target="_blank" rel="noopener noreferrer">
            código-fonte
          </a>
        </p>
      </footer>
    </div>
  );
}
