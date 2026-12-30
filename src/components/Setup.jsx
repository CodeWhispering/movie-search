/** Tela exibida quando o servidor ainda não tem um token do TMDB. Nada de dados inventados. */
export function Setup() {
  return (
    <section className="setup" aria-labelledby="setup-title">
      <p className="eyebrow">Configuração necessária</p>
      <h1 id="setup-title">Falta conectar o app ao TMDB</h1>
      <p>
        Os filmes vêm da API do The Movie Database (TMDB), que exige um token gratuito. Por segurança, o token fica só no servidor deste
        app: o navegador nunca o recebe.
      </p>
      <ol className="setup__steps">
        <li>
          Crie uma conta em <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener noreferrer">themoviedb.org</a> e peça
          acesso à API em <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer">Configurações → API</a>.
        </li>
        <li>
          Copie o <strong>API Read Access Token</strong>.
        </li>
        <li>
          Na pasta do projeto, copie <code>.env.example</code> para <code>.env</code> e preencha:
          <pre>
            <code>TMDB_TOKEN=cole_seu_token_aqui</code>
          </pre>
        </li>
        <li>
          Reinicie com <code>npm run dev</code> (ou <code>npm start</code> em produção) e recarregue esta página.
        </li>
      </ol>
      <p className="setup__note">O arquivo <code>.env</code> está no <code>.gitignore</code>: o token não vai para o repositório.</p>
    </section>
  );
}
