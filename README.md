![Sessão — Buscador de Filmes](.github/banner.png)

# Sessão — Buscador de Filmes

[![Testes](https://github.com/CodeWhispering/movie-search/actions/workflows/testes.yml/badge.svg)](https://github.com/CodeWhispering/movie-search/actions/workflows/testes.yml)

Buscador de filmes em **React** com dados do **TMDB** acessados por um **proxy Node.js** próprio: o token da API fica no servidor e nunca chega ao navegador. Busca, filmes em alta, gêneros, detalhes com elenco, **classificação indicativa brasileira**, trailer, **onde assistir no Brasil** e uma lista pessoal.

![Sessão — início](screenshots/desktop.png)

## O problema

Escolher um filme envolve abrir várias abas: uma para a sinopse, outra para a nota, outra para saber se ele está em algum streaming no Brasil e outra para ver a classificação indicativa. O Sessão junta tudo em português, numa interface rápida, e guarda o que você quer assistir.

O projeto também mostra a forma certa de consumir uma API com credencial num app web: o front-end conversa só com o próprio servidor, que guarda o token, valida parâmetros, faz cache e limita requisições.

## Funcionalidades

**Interface (React 19)**
- **Em alta na semana** com destaque do primeiro filme, grade de pôsteres e "Carregar mais"
- **Busca enquanto digita** (atraso de 450 ms, sem encher o histórico do navegador), com filtro por ano e contagem de resultados
- **Gêneros** com ordenação (populares, mais bem avaliados, lançamentos recentes) e filtro por ano
- **Página do filme**: pôster, fundo, duração, gêneros, nota e votos, direção, roteiro, data de lançamento, idioma original, elenco principal com fotos
- **Classificação indicativa do Brasil** com as cores oficiais (L, 10, 12, 14, 16, 18), priorizando o lançamento em cinema
- **Trailer no YouTube**, preferindo o oficial em português
- **Onde assistir no Brasil**: streaming, grátis, com anúncios, aluguel e compra, com o crédito da JustWatch exigido pelo TMDB
- **Minha lista**: adicionar pelo "+", marcar como assistido, contador no menu e sincronização entre abas (localStorage)
- Rotas por hash (`#/filme/598`, `#/busca?q=duna&ano=2024`, `#/genero/878?ordem=rating`, `#/lista`): links compartilháveis em qualquer hospedagem
- Esqueleto de carregamento, estados vazios e erros com "Tentar novamente"; respostas antigas são canceladas ao trocar de tela
- **Sem token configurado**, a interface mostra o passo a passo de configuração. Nenhum dado é inventado para preencher a tela.
- Atalho `/` para buscar; responsivo e acessível (landmarks, `aria-pressed`, textos alternativos)

**Servidor (Node.js, sem dependências)**
- Token via **`TMDB_TOKEN`** (Bearer, recomendado) ou `TMDB_API_KEY`, lido do `.env`
- Rotas próprias: `/api/status`, `/api/trending`, `/api/genres`, `/api/discover`, `/api/search`, `/api/movie/:id`
- **Validação** de página (1–500), ano, id, ordenação (lista fechada) e tamanho da busca; `include_adult=false` sempre
- **Normalização**: o navegador recebe só os campos usados, e caminhos de imagem e links passam por filtro
- **Cache em memória** com prazo (10 min para listas, 1 h para filmes, 24 h para gêneros), limite de itens e agrupamento de requisições simultâneas iguais
- **Limite de requisições** por cliente (120/min) com `Retry-After`
- Erros do TMDB traduzidos sem vazar detalhes: token recusado, filme inexistente, limite do TMDB, tempo esgotado
- Cabeçalhos de segurança (CSP liberando só `image.tmdb.org` para imagens), proteção contra *path traversal* ao servir o build

## Tecnologias

- **React 19** + **Vite** no front-end; **Node.js** (`node:http`) no servidor
- **Vitest**, **Testing Library** e jsdom
- Fontes Big Shoulders Display e Instrument Sans via `@fontsource`

## Configuração

1. Crie uma conta gratuita em [themoviedb.org](https://www.themoviedb.org/signup) e solicite acesso à API em **Configurações → API**.
2. Copie o **API Read Access Token**.
3. Crie o `.env` a partir do exemplo e preencha o token:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
# Linux/macOS
cp .env.example .env
```

| Variável | Padrão | Descrição |
|---|---|---|
| `TMDB_TOKEN` | — | Token de leitura do TMDB (Bearer). **Obrigatório**, ou use `TMDB_API_KEY` |
| `TMDB_API_KEY` | — | Chave v3, usada só se `TMDB_TOKEN` estiver vazio |
| `PORT` | `3004` | Porta do servidor |
| `HOST` | `127.0.0.1` | Endereço (use `0.0.0.0` para expor na rede) |
| `TRUST_PROXY` | `false` | `true` atrás de proxy reverso (usa `X-Forwarded-For` no limite de requisições) |

O `.env` está no `.gitignore`. Nunca coloque o token em código do front-end: tudo que vai para o navegador pode ser lido por qualquer pessoa.

## Instalação e execução

> **No Windows:** dois cliques em `iniciar.bat` instalam as dependências (só na primeira vez) e abrem o projeto.

Requisitos: **Node.js 20+** e npm.

```bash
git clone https://github.com/CodeWhispering/movie-search.git
cd movie-search
npm install
npm run dev      # servidor (3004) + Vite (5173) juntos — abra http://localhost:5173
```

Produção:

```bash
npm run build    # gera dist/
npm start        # o servidor entrega a API e o build em http://localhost:3004
```

`npm run dev` usa `process.execPath` para subir os dois processos, então funciona igual no Windows, Linux e macOS.

## Estrutura

```
movie-search/
├── server/
│   ├── index.js        # Lê o .env e inicia o servidor
│   ├── app.js          # Rotas /api, limite de requisições, cabeçalhos e arquivos estáticos
│   ├── tmdb.js         # Cliente do TMDB, validação e normalização
│   └── cache.js        # Cache com prazo e limitador de requisições
├── scripts/dev.js      # Servidor + Vite em paralelo
├── src/
│   ├── App.jsx         # Cabeçalho, rotas e telas
│   ├── components/     # Detalhes do filme, configuração, cartões e grades
│   ├── hooks/          # Rotas por hash, carregamento com cancelamento, minha lista
│   └── lib/            # Cliente do proxy, formatação, rotas e lista (puro)
├── tests/              # Vitest + TMDB simulado com fixtures
└── .env.example
```

## Testes

```bash
npm test
```

33 testes, sem internet. Um "TMDB falso" (`tests/fake-tmdb.js`) responde com fixtures no formato oficial:

- cliente do TMDB: Bearer × `api_key`, idioma, parâmetros de busca e descoberta, validação, erros 401/404/429, rede e tempo esgotado;
- normalização dos detalhes: classificação BR, trailer preferido, elenco, provedores ordenados, filtros de links e imagens suspeitos;
- servidor HTTP real em porta aleatória: status sem vazar o token, cache e agrupamento de requisições, erros em JSON, 405, limite de requisições, servidor sem token e *path traversal*;
- interface com Testing Library falando com o servidor real: tela de configuração, em alta com paginação, minha lista, busca enquanto digita, detalhes, filme inexistente, gênero e servidor fora do ar.

## Capturas de tela

| Detalhes | Minha lista | Sem token |
|---|---|---|
| ![Detalhes](screenshots/detail.png) | ![Lista](screenshots/watchlist.png) | ![Configuração](screenshots/setup.png) |

| Mobile | Detalhes no mobile |
|---|---|
| ![Mobile](screenshots/mobile.png) | ![Detalhes mobile](screenshots/mobile-detail.png) |

> As capturas foram geradas por um teste automatizado num ambiente **sem acesso à internet**: o servidor real rodou com um TMDB simulado pelas fixtures, e os pôsteres, fotos e logos são **ilustrações abstratas geradas pelo teste**, não as artes oficiais. Títulos, direção e elenco correspondem aos filmes; notas e serviços de streaming são ilustrativos. Com um token válido, o app mostra os dados e as imagens reais do TMDB.

## Atribuição

Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB. Dados de onde assistir: JustWatch. Ao publicar, siga as [regras de atribuição do TMDB](https://www.themoviedb.org/about/logos-attribution), incluindo o logotipo oficial, que não foi incluído no repositório.

## Licença

MIT (código). Os dados e imagens pertencem ao TMDB e aos respectivos detentores.
