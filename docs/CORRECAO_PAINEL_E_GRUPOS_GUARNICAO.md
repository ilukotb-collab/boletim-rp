# Correção do seletor do Painel e organização de cadastros

## Painel administrativo
- O filtro de cidade agora converte o ID interno selecionado para o nome legível da cidade.
- O rótulo da cidade continua correto enquanto a lista é carregada e informa quando um ID salvo não corresponde mais a uma cidade cadastrada.
- O valor enviado à API continua sendo o ID da cidade; apenas a apresentação ao usuário foi corrigida.

## Cadastros > Equipes e pessoas
- As abas **Viaturas** e **Policiais** agora apresentam os registros agrupados pela guarnição vinculada.
- Os grupos são ordenados por corporação (PM, PC e GCM) e pelo nome da guarnição.
- Viaturas são ordenadas por prefixo; policiais por patente e nome.
- Registros sem guarnição e registros com vínculo que não corresponde a uma guarnição cadastrada aparecem em grupos separados, sem expor IDs internos.
- Os comandos de cadastrar, editar e excluir foram mantidos.

## Publicação
As alterações desta versão estão restritas ao frontend. Atualize a pasta `frontend` na Vercel. O backend/Render não precisa ser alterado para estas duas correções.
