/**
 * Cache em memória com prazo de validade e limite de itens (descarta o mais
 * antigo). Também agrupa requisições iguais simultâneas em uma só.
 */
export function createCache({ maxEntries = 500, now = () => Date.now() } = {}) {
  const entries = new Map();
  const pending = new Map();

  return {
    get size() {
      return entries.size;
    },

    async wrap(key, ttlMs, load) {
      const hit = entries.get(key);
      if (hit && hit.expires > now()) {
        // move para o fim (mais recente)
        entries.delete(key);
        entries.set(key, hit);
        return hit.value;
      }
      if (pending.has(key)) return pending.get(key);
      const promise = (async () => {
        try {
          const value = await load();
          entries.delete(key);
          entries.set(key, { value, expires: now() + ttlMs });
          while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
          return value;
        } finally {
          pending.delete(key);
        }
      })();
      pending.set(key, promise);
      return promise;
    },

    clear() {
      entries.clear();
    },
  };
}

/** Limite de requisições por cliente numa janela deslizante. */
export function createRateLimiter({ limit = 120, windowMs = 60_000, now = () => Date.now() } = {}) {
  const hits = new Map();
  return {
    allow(key) {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((ts) => t - ts < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfter: Math.ceil((windowMs - (t - recent[0])) / 1000) };
      }
      recent.push(t);
      hits.set(key, recent);
      if (hits.size > 5000) for (const k of hits.keys()) if (k !== key) { hits.delete(k); break; }
      return { ok: true };
    },
  };
}
