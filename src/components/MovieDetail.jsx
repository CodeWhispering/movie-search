import { useEffect } from 'react';
import { api } from '../lib/api.js';
import { formatDate, formatRuntime, formatVotes, imageUrl, joinNames, languageName } from '../lib/format.js';
import { useApi } from '../hooks/useApi.js';
import { CertBadge, ErrorState, Poster, Rating } from './Shared.jsx';

const PROVIDER_GROUPS = [
  ['flatrate', 'Streaming'],
  ['free', 'Grátis'],
  ['ads', 'Grátis com anúncios'],
  ['rent', 'Aluguel'],
  ['buy', 'Compra'],
];

function Providers({ watch, title }) {
  const groups = watch ? PROVIDER_GROUPS.filter(([key]) => watch[key]?.length) : [];
  return (
    <section className="providers" aria-labelledby="providers-title">
      <h2 id="providers-title">Onde assistir no Brasil</h2>
      {groups.length === 0 ? (
        <p className="muted">Nenhuma opção de streaming, aluguel ou compra informada para o Brasil no momento.</p>
      ) : (
        <>
          {groups.map(([key, label]) => (
            <div className="providers__group" key={key}>
              <p className="providers__label">{label}</p>
              <ul className="providers__list">
                {watch[key].map((p) => (
                  <li key={p.id} title={p.name}>
                    {p.logo ? <img src={imageUrl(p.logo, 'w92')} alt="" loading="lazy" /> : <span className="providers__fallback">{p.name[0]}</span>}
                    <span>{p.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {watch.link && (
            <a className="providers__more" href={watch.link} target="_blank" rel="noopener noreferrer">
              Ver todas as opções para {title} ↗
            </a>
          )}
        </>
      )}
      <p className="providers__credit">
        Dados de disponibilidade fornecidos pela{' '}
        <a href="https://www.justwatch.com/br" target="_blank" rel="noopener noreferrer">
          JustWatch
        </a>
        .
      </p>
    </section>
  );
}

export function MovieDetail({ id, watchlist }) {
  const { data: movie, error, loading, reload } = useApi((signal) => api.movie(id, { signal }), `movie:${id}`);

  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [id]);
  useEffect(() => {
    if (movie) document.title = `${movie.title}${movie.year ? ` (${movie.year})` : ''} — Sessão`;
  }, [movie]);

  if (error) {
    return (
      <ErrorState
        error={error}
        title={error.code === 'not_found' ? 'Filme não encontrado' : 'Não foi possível abrir o filme'}
        onRetry={error.code === 'not_found' ? null : reload}
      />
    );
  }
  if (loading || !movie) {
    return (
      <div className="detail detail--loading" aria-busy="true">
        <p className="muted">Carregando filme…</p>
      </div>
    );
  }

  const saved = watchlist.has(movie.id);
  const facts = [
    movie.year && <span key="y">{movie.year}</span>,
    movie.certification && <CertBadge key="c" code={movie.certification} />,
    formatRuntime(movie.runtime) && <span key="r">{formatRuntime(movie.runtime)}</span>,
    movie.genres.length > 0 && <span key="g">{movie.genres.map((g) => g.name).join(', ')}</span>,
  ].filter(Boolean);
  const backdrop = imageUrl(movie.backdrop, 'w1280');

  return (
    <article className="detail">
      <div className="detail__hero" style={backdrop ? { '--backdrop': `url("${backdrop}")` } : undefined}>
        <div className="detail__hero-inner">
          <Poster path={movie.poster} title={movie.title} size="w500" className="detail__poster" />
          <div className="detail__intro">
            <h1>{movie.title}</h1>
            {movie.originalTitle && movie.originalTitle !== movie.title && <p className="detail__original">{movie.originalTitle}</p>}
            <p className="detail__facts">{facts.flatMap((f, i) => (i ? [<span key={`s${i}`} className="dot" aria-hidden="true">·</span>, f] : [f]))}</p>
            {movie.tagline && <p className="detail__tagline">“{movie.tagline}”</p>}
            <div className="detail__score">
              <Rating value={movie.rating} votes={movie.votes} />
              <span className="muted">{formatVotes(movie.votes)} no TMDB</span>
            </div>
            <div className="detail__actions">
              <button type="button" className={`btn btn--primary${saved ? ' is-saved' : ''}`} aria-pressed={saved} onClick={() => watchlist.toggle(movie)}>
                {saved ? '✓ Na minha lista' : '+ Minha lista'}
              </button>
              {movie.trailer && (
                <a className="btn" href={`https://www.youtube.com/watch?v=${movie.trailer.key}`} target="_blank" rel="noopener noreferrer">
                  ▶ Trailer{movie.trailer.language === 'pt' ? ' (português)' : ''}
                </a>
              )}
              <a className="btn btn--ghost" href={`https://www.themoviedb.org/movie/${movie.id}`} target="_blank" rel="noopener noreferrer">
                Ver no TMDB ↗
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="detail__body">
        <section className="detail__main">
          <h2>Sinopse</h2>
          <p className="detail__overview">{movie.overview || 'Sinopse ainda não disponível em português.'}</p>

          <dl className="crew">
            {movie.directors.length > 0 && (
              <div>
                <dt>Direção</dt>
                <dd>{joinNames(movie.directors)}</dd>
              </div>
            )}
            {movie.writers.length > 0 && (
              <div>
                <dt>Roteiro</dt>
                <dd>{joinNames(movie.writers)}</dd>
              </div>
            )}
            {formatDate(movie.releaseDate) && (
              <div>
                <dt>Lançamento</dt>
                <dd>{formatDate(movie.releaseDate)}</dd>
              </div>
            )}
            {languageName(movie.originalLanguage) && (
              <div>
                <dt>Idioma original</dt>
                <dd>{languageName(movie.originalLanguage)}</dd>
              </div>
            )}
          </dl>

          {movie.cast.length > 0 && (
            <section aria-labelledby="cast-title">
              <h2 id="cast-title">Elenco principal</h2>
              <ul className="cast">
                {movie.cast.map((c) => (
                  <li key={c.id}>
                    {c.photo ? (
                      <img src={imageUrl(c.photo, 'w185')} alt="" loading="lazy" />
                    ) : (
                      <span className="cast__initial" aria-hidden="true">
                        {c.name[0]}
                      </span>
                    )}
                    <span className="cast__name">{c.name}</span>
                    {c.character && <span className="cast__role">{c.character}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
        <aside className="detail__side">
          <Providers watch={movie.watch} title={movie.title} />
        </aside>
      </div>
    </article>
  );
}
