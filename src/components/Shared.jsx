import { certificationInfo, formatRating, imageUrl } from '../lib/format.js';

export function Poster({ path, title, size = 'w342', className = '' }) {
  const src = imageUrl(path, size);
  return (
    <div className={`poster ${className}`}>
      {src ? (
        <img src={src} alt={`Pôster de ${title}`} loading="lazy" decoding="async" />
      ) : (
        <div className="poster__empty" role="img" aria-label={`${title} (sem pôster)`}>
          <span>{title}</span>
        </div>
      )}
    </div>
  );
}

export function Rating({ value, votes }) {
  const text = formatRating(value);
  if (!text || !votes) return <span className="rating rating--none">sem nota</span>;
  return (
    <span className="rating" title={`Nota média dos usuários do TMDB (${votes} votos)`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
      </svg>
      {text}
    </span>
  );
}

export function CertBadge({ code }) {
  const info = certificationInfo(code);
  if (!info) return null;
  return (
    <span className="cert" style={{ background: info.color, color: info.ink }} title={`Classificação indicativa: ${info.label}`}>
      {info.code}
    </span>
  );
}

export function MovieCard({ movie, saved, onToggleSave }) {
  return (
    <li className="card">
      <a className="card__link" href={`#/filme/${movie.id}`}>
        <Poster path={movie.poster} title={movie.title} />
        <span className="card__title">{movie.title}</span>
      </a>
      <div className="card__meta">
        <span>{movie.year ?? 's/ data'}</span>
        <Rating value={movie.rating} votes={movie.votes} />
      </div>
      {onToggleSave && (
        <button
          type="button"
          className={`save save--mini${saved ? ' is-saved' : ''}`}
          aria-pressed={saved}
          aria-label={saved ? `Remover ${movie.title} da minha lista` : `Adicionar ${movie.title} à minha lista`}
          onClick={() => onToggleSave(movie)}
        >
          {saved ? '✓' : '+'}
        </button>
      )}
    </li>
  );
}

export function MovieGrid({ movies, watchlist, label }) {
  return (
    <ul className="grid" aria-label={label}>
      {movies.map((m) => (
        <MovieCard key={m.id} movie={m} saved={watchlist.has(m.id)} onToggleSave={watchlist.toggle} />
      ))}
    </ul>
  );
}

export function SkeletonGrid({ count = 10 }) {
  return (
    <ul className="grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="card card--skeleton">
          <div className="poster" />
          <span className="skeleton-line" />
        </li>
      ))}
    </ul>
  );
}

export function ErrorState({ error, onRetry, title = 'Algo deu errado' }) {
  return (
    <div className="state state--error" role="alert">
      <p className="state__title">{title}</p>
      <p>{error?.message ?? 'Erro desconhecido.'}</p>
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          Tentar novamente
        </button>
      )}
    </div>
  );
}

/** Grade paginada com estados de carregando, vazio e erro. */
export function PagedGrid({ paged, watchlist, label, empty }) {
  if (paged.error && paged.items.length === 0) return <ErrorState error={paged.error} onRetry={paged.retry} />;
  if (paged.loading && paged.items.length === 0) return <SkeletonGrid />;
  if (!paged.loading && paged.items.length === 0) return <div className="state">{empty}</div>;
  return (
    <>
      <MovieGrid movies={paged.items} watchlist={watchlist} label={label} />
      <div className="more">
        {paged.error ? (
          <ErrorState error={paged.error} onRetry={paged.retry} title="Não foi possível carregar mais" />
        ) : paged.hasMore ? (
          <button type="button" className="btn" onClick={paged.loadMore} disabled={paged.loading}>
            {paged.loading ? 'Carregando…' : 'Carregar mais'}
          </button>
        ) : (
          <p className="more__end">Fim dos resultados.</p>
        )}
      </div>
    </>
  );
}
