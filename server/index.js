/**
 * Inicia o proxy do TMDB. Variáveis de ambiente (veja .env.example):
 *   TMDB_TOKEN ou TMDB_API_KEY, PORT, HOST, TRUST_PROXY, SERVE_STATIC
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMovieServer } from './app.js';
import { createTmdbClient } from './tmdb.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// .env simples (CHAVE=valor), sem dependências; variáveis já definidas têm prioridade
const envFile = resolve(root, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const port = Number(process.env.PORT || 3004);
const host = process.env.HOST || '127.0.0.1';
const token = (process.env.TMDB_TOKEN ?? '').trim();
const apiKey = (process.env.TMDB_API_KEY ?? '').trim();
const staticDir = process.env.SERVE_STATIC === 'false' ? null : resolve(root, 'dist');

const tmdb = token || apiKey ? createTmdbClient({ token, apiKey }) : null;
const { server } = createMovieServer({
  tmdb,
  staticDir: staticDir && existsSync(staticDir) ? staticDir : null,
  trustProxy: process.env.TRUST_PROXY === 'true',
});

server.listen(port, host, () => {
  console.log(`Proxy do TMDB em http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
  if (!tmdb) console.warn('Sem TMDB_TOKEN/TMDB_API_KEY: a interface vai mostrar as instruções de configuração.');
  else console.log(`Autenticação: ${token ? 'token de leitura (Bearer)' : 'API key v3'}`);
  if (staticDir && !existsSync(staticDir)) console.log('Interface não compilada: rode "npm run build" ou use "npm run dev".');
});

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
