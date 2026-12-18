# Atualização — Seletor global de cidade

## O que mudou
- O seletor de cidade foi movido para o cabeçalho global, ao lado de Gerar B.O., Cadastros e Settings.
- A cidade selecionada continua sincronizada entre as três páginas por meio do armazenamento e do evento global já utilizado pelo projeto.
- Os seletores duplicados foram removidos de Gerar B.O., Cadastros e Settings.
- Ao trocar de cidade na tela Gerar B.O., o sistema pede confirmação e limpa os campos ligados à cidade anterior (viatura, policiais, suspeitos e veículo), evitando misturar registros.
- A navegação e o seletor foram compactados para telas menores; no celular, Settings aparece como ícone.

## Arquivos alterados
- `frontend/src/components/AppShell.tsx`
- `frontend/src/pages/BoBuilder.tsx`
- `frontend/src/pages/Cadastros.tsx`
- `frontend/src/pages/Settings.tsx`

## Publicação
Esta atualização altera somente o frontend. Atualize o GitHub e faça o redeploy na Vercel. Não é necessário redeploy no Render.

## Validação
Os quatro arquivos passaram pela validação de sintaxe TSX usando o compilador TypeScript. O build completo do Vite/TypeScript não foi executado neste ambiente porque as dependências do frontend não estão instaladas.
