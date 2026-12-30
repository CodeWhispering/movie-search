// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { createMovieServer } from '../server/app.js';
import { createTmdbClient } from '../server/tmdb.js';
import { WATCHLIST_KEY } from '../src/lib/watchlist.js';
import { createFakeTmdb } from './fake-tmdb.js';

// A interface conversa com o proxy de verdade (rodando nesta mesma máquina),
// que por sua vez usa um TMDB simulado com as fixtures.
const nodeFetch = globalThis.fetch;
let configured;
let unconfigured;
let base;

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
}

beforeAll(async () => {
  configured = createMovieServer({ tmdb: createTmdbClient({ token: 'token-de-teste', fetchImpl: createFakeTmdb().fetchImpl }), rateLimit: 10000 }).server;
  unconfigured = createMovieServer({ tmdb: null }).server;
  const [a, b] = await Promise.all([listen(configured), listen(unconfigured)]);
  base = { configured: a, unconfigured: b };
});
afterAll(async () => {
  await Promise.all([configured, unconfigured].map((s) => new Promise((r) => s.close(r))));
});

function useServer(which) {
  globalThis.fetch = (path, init) => nodeFetch(base[which] + path, init);
}

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
  window.scrollTo = () => {};
});
afterEach(cleanup);

function go(hash) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('sem token configurado', () => {
  it('mostra as instruções de configuração e nenhum filme', async () => {
    useServer('unconfigured');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Falta conectar o app ao TMDB' })).toBeTruthy();
    expect(screen.getByText(/TMDB_TOKEN=cole_seu_token_aqui/)).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Filmes em alta' })).toBeNull();
  });
});

describe('com o TMDB', () => {
  beforeEach(() => useServer('configured'));

  it('mostra destaque, gêneros e filmes em alta com paginação', async () => {
    render(<App />);
    const grid = await screen.findByRole('list', { name: 'Filmes em alta' });
    expect(within(grid).getAllByRole('listitem')).toHaveLength(12);
    expect(screen.getByRole('heading', { level: 1, name: 'Cidade de Deus' })).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'Ficção científica' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(within(grid).getAllByRole('listitem')).toHaveLength(14));
    expect(screen.getByText('Fim dos resultados.')).toBeTruthy();
    expect(screen.getByText(/não é endossado nem certificado pelo TMDB/)).toBeTruthy();
  });

  it('guarda filmes na minha lista e marca como assistido', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar Matrix à minha lista' }));
    expect(screen.getByRole('button', { name: 'Remover Matrix da minha lista' }).getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem(WATCHLIST_KEY))[0].title).toBe('Matrix');
    expect(screen.getByRole('link', { name: /Minha lista/ }).textContent).toBe('Minha lista1');

    go('#/lista');
    const item = await screen.findByText('Matrix');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Assistido' }));
    expect(item.closest('li').className).toBe('is-watched');
    expect(screen.getByText('0 para assistir · 1 assistidos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Matrix' }));
    expect(screen.getByText(/Sua lista está vazia/)).toBeTruthy();
  });

  it('busca enquanto digita e informa quando não acha', async () => {
    render(<App />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar filmes' }), { target: { value: 'cidade de deus' } });
    await waitFor(() => expect(window.location.hash).toBe('#/busca?q=cidade+de+deus'), { timeout: 2000 });
    const grid = await screen.findByRole('list', { name: 'Resultados da busca' });
    expect(within(grid).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('2 filmes encontrados')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Cidade de Deus: 10 Anos Depois (sem pôster)' })).toBeTruthy();

    go('#/busca?q=zzzz');
    expect(await screen.findByText(/Nenhum filme encontrado para “zzzz”/)).toBeTruthy();
  });

  it('abre os detalhes com classificação, elenco, trailer e onde assistir', async () => {
    window.location.hash = '#/filme/598';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Cidade de Deus' })).toBeTruthy();
    expect(screen.getByTitle('Classificação indicativa: Não recomendado para menores de 16 anos').textContent).toBe('16');
    expect(screen.getByText('2 h 10 min')).toBeTruthy();
    expect(screen.getByText('Fernando Meirelles e Kátia Lund')).toBeTruthy();
    expect(screen.getByText('Seu Jorge')).toBeTruthy();
    expect(screen.getByRole('link', { name: '▶ Trailer (português)' }).getAttribute('href')).toBe('https://www.youtube.com/watch?v=exemploPT01');
    const providers = screen.getByRole('region', { name: 'Onde assistir no Brasil' });
    expect(within(providers).getByText('Globoplay')).toBeTruthy();
    expect(within(providers).getByRole('link', { name: 'JustWatch' })).toBeTruthy();
    expect(document.title).toBe('Cidade de Deus (2002) — Sessão');
    fireEvent.click(screen.getByRole('button', { name: '+ Minha lista' }));
    expect(screen.getByRole('button', { name: '✓ Na minha lista' })).toBeTruthy();
  });

  it('filme inexistente mostra mensagem sem botão de tentar de novo', async () => {
    window.location.hash = '#/filme/1';
    render(<App />);
    expect(await screen.findByText('Filme não encontrado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull();
  });

  it('filtra por gênero e muda a ordenação', async () => {
    window.location.hash = '#/genero/878';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ficção científica' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ordenar' }), { target: { value: 'rating' } });
    await waitFor(() => expect(window.location.hash).toBe('#/genero/878?ordem=rating'));
    expect(await screen.findByRole('list', { name: 'Filmes de Ficção científica' })).toBeTruthy();
  });

  it('servidor fora do ar mostra erro com "Tentar novamente"', async () => {
    globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    render(<App />);
    expect(await screen.findByText('Servidor do app indisponível')).toBeTruthy();
    useServer('configured');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Filmes em alta' })).toBeTruthy();
  });
});
