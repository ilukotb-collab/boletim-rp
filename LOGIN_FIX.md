# Correção do login (18/12/2026)

## Sintoma

Após inserir usuário e senha e clicar em **Entrar**, o navegador permanecia na tela de login. Ao recarregar a página, a sessão aparecia autenticada.

## Causa provável

A API já devolvia o usuário autenticado e definia o cookie httpOnly, mas o frontend limpava todo o cache do React Query e navegava sem aproveitar os dados do login. A página protegida fazia uma nova consulta imediata a `/api/auth/me`; uma falha/atraso nessa primeira consulta fazia a interface continuar exibindo o login, embora o cookie já estivesse salvo para a próxima navegação.

## Correção

- `Login.tsx`: recebe o usuário retornado por `/auth/login`, chama `beginSession(user)` e só então navega para `/`.
- `session.ts`: remove os dados de consultas antigas e inicializa o cache `['me']` com o usuário confirmado pela própria resposta do login.
- A limpeza não remove mais o cache de mutations enquanto o callback de login ainda está executando.
- O cookie httpOnly continua sendo criado e gerenciado exclusivamente pelo backend.

## Publicação

Substitua o projeto no repositório conectado à Vercel e aguarde o novo deploy do frontend. Não é necessário alterar variáveis do Render, banco de dados, chave Gemini ou usuários existentes.

## Validação realizada

- Backend Python: `compileall` concluído sem erros.
- Verificações estáticas do fluxo Login/Session concluídas.
- Sintaxe TSX validada pelo parser do TypeScript.
- A compilação completa do frontend não pôde ser concluída neste ambiente porque as dependências do frontend (`@types/node` e `vite/client`, entre outras) não estão instaladas. Não foi executado teste real no navegador/ambiente de produção.
