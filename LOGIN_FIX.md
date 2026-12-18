# Correção do login — 18/12/2026

## Sintoma

Após inserir usuário e senha e clicar em **Entrar**, o navegador permanecia na tela de login. Ao atualizar a página, a sessão aparecia autenticada.

## Correção aplicada

- `frontend/src/lib/api.ts` usa exclusivamente o caminho relativo `/api`, sem direcionar o navegador diretamente ao domínio Render. Em produção, `frontend/vercel.json` encaminha `/api/:path*` ao backend. Assim, o navegador recebe e envia o cookie de sessão no mesmo domínio do site.
- `Login.tsx` aguarda `/auth/login` e, em seguida, consulta `/auth/me`. Só navega para a página principal quando o backend confirma que o cookie foi aceito.
- `session.ts` limpa os dados antigos do React Query e armazena o usuário confirmado em `['me']` antes da navegação.
- O cookie httpOnly continua sob responsabilidade do backend.

## Publicação e teste

1. Publique o backend atualizado no Render.
2. Publique o frontend atualizado na Vercel, mantendo o rewrite `/api/:path*` em `frontend/vercel.json`.
3. Não configure `VITE_API_URL` apontando diretamente para o Render; essa variável deixou de ser usada pelo frontend.
4. Teste o login sem atualizar a página e confirme que o usuário entra imediatamente.

## Limite de validação

A sintaxe Python e a sintaxe TypeScript/TSX foram verificadas. Não foi possível fazer teste real de navegador/produção neste ambiente, e o build completo do frontend não foi executado porque `node_modules` não está instalado.
