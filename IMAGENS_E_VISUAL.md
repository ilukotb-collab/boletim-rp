# Atualização visual — imagens do BO Polícia

## O que mudou

- Foi criada uma imagem original de patrulhamento urbano noturno e salva em `frontend/public/images/patrol-hero.webp`.
- A tela de acesso ganhou uma composição em duas colunas no desktop: imagem de apresentação de um lado e formulário de login do outro. Em telas menores, a imagem se adapta para um banner compacto acima do formulário.
- A imagem também aparece de forma discreta nos cabeçalhos de Gerar B.O., Painel administrativo, Histórico, Cadastros e Settings.
- Os formulários, os campos, a prévia do documento e as ações existentes não foram alterados funcionalmente.
- A imagem foi convertida para WebP com aproximadamente 168 KB para reduzir o impacto no carregamento.

## Arquivos alterados

- `frontend/src/index.css`
- `frontend/src/pages/Login.tsx`
- `frontend/src/pages/BoBuilder.tsx`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/Historico.tsx`
- `frontend/src/pages/Cadastros.tsx`
- `frontend/src/pages/Settings.tsx`
- `frontend/public/images/patrol-hero.webp` (novo)

## Publicação

Substitua os arquivos pelas versões deste pacote no GitHub. Como as mudanças são somente no frontend, o deploy deve ser feito pela Vercel após o push.

## Validação

Os arquivos TSX modificados passaram pela análise sintática do parser TypeScript e o CSS passou na verificação de balanceamento de chaves e referências ao arquivo de imagem. A compilação completa (`npm run build`) não foi concluída neste ambiente porque o ZIP não inclui dependências e a tentativa de instalá-las expirou.
