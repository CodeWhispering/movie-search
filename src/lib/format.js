/** Formatação de dados de filmes em português. */

export const IMAGE_BASE = 'https://image.tmdb.org/t/p';

/** URL de imagem do TMDB. Tamanhos usados: w185, w342, w500, w780, w1280. */
export function imageUrl(path, size = 'w342') {
  return path ? `${IMAGE_BASE}/${size}${path}` : null;
}

export function formatRuntime(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function formatRating(value) {
  if (!Number.isFinite(value) || value <= 0) return null;
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function formatVotes(n) {
  if (!Number.isFinite(n)) return '';
  return `${new Intl.NumberFormat('pt-BR', { notation: n >= 10000 ? 'compact' : 'standard' }).format(n)} ${n === 1 ? 'voto' : 'votos'}`;
}

const longDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function formatDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '')) return null;
  return longDate.format(new Date(`${iso}T12:00:00Z`));
}

/**
 * Classificação indicativa brasileira (ClassInd): cores oficiais por faixa.
 * O TMDB usa "L", "10", "12", "14", "16" e "18" para o Brasil.
 */
export const CERTIFICATIONS = {
  L: { label: 'Livre', color: '#0c9447', ink: '#fff' },
  10: { label: 'Não recomendado para menores de 10 anos', color: '#0f7dc2', ink: '#fff' },
  12: { label: 'Não recomendado para menores de 12 anos', color: '#f8c411', ink: '#1d1815' },
  14: { label: 'Não recomendado para menores de 14 anos', color: '#e67824', ink: '#fff' },
  16: { label: 'Não recomendado para menores de 16 anos', color: '#db2827', ink: '#fff' },
  18: { label: 'Não recomendado para menores de 18 anos', color: '#1d1815', ink: '#fff' },
};

export function certificationInfo(code) {
  const key = String(code ?? '').trim().toUpperCase().replace(/^AL$/, 'L');
  return CERTIFICATIONS[key] ? { code: key, ...CERTIFICATIONS[key] } : null;
}

const LANGUAGES = new Intl.DisplayNames(['pt-BR'], { type: 'language' });
export function languageName(code) {
  if (!/^[a-z]{2,3}$/.test(code ?? '')) return null;
  try {
    const name = LANGUAGES.of(code);
    return name && name !== code ? name.charAt(0).toUpperCase() + name.slice(1) : null;
  } catch {
    return null;
  }
}

export function joinNames(list) {
  if (!list?.length) return '';
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')} e ${list.at(-1)}`;
}
