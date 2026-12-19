# Painel administrativo e histórico consolidado de B.O.s

## O que foi incluído

- Dashboard administrativo com totais de boletins registrados, produção do dia, últimos sete dias e mês atual.
- Gráfico de produção diária, lista dos usuários com mais boletins registrados e ranking dos tipos de ocorrência no mês.
- Registro estruturado do tipo de ocorrência, guarnição e prefixo da viatura em novos boletins, para alimentar os indicadores.
- Filtro do painel por cidade ou todas as cidades.
- Histórico administrativo com pesquisa por título, autor ou trecho do texto, filtro de cidade e paginação.
- Visualização do texto integral, cópia e download TXT do boletim.
- Links para o painel e o histórico no menu principal, exibidos somente para administradores.

## Como a contagem funciona

O sistema recebe o evento de registro quando o policial copia ou baixa o B.O. O mesmo texto, dentro da mesma cidade, é consolidado em um registro único. Assim, copiar e depois baixar o mesmo documento não aumenta a quantidade de boletins no dashboard; as ações ficam contadas dentro do mesmo registro.

A gravação continua vinculada ao texto final enviado pelo frontend, e não ao preenchimento parcial do formulário. O tipo de ocorrência, a guarnição e o prefixo da viatura são gravados como metadados para permitir indicadores sem tentar interpretar o texto livre.

## Histórico anterior

Na primeira abertura do dashboard ou do histórico depois da atualização, o backend consolida os eventos `bo_gerado` já existentes em uma coleção `boletins`. A migração é marcada em `system_migrations` e usa operações idempotentes para poder ser retomada se houver interrupção.

Os logs antigos não armazenavam a cidade. Por isso, esses registros aparecem como **Cidade não identificada** e não podem ser atribuídos retroativamente a uma cidade com segurança. A origem (cópia/download) e a quantidade exata de ações também não são reconstruídas para esses registros antigos.

## Publicação

1. Atualize o backend no Render com os arquivos da pasta `backend`.
2. Atualize o frontend na Vercel com os arquivos da pasta `frontend`.
3. Não é necessário criar variáveis de ambiente novas. O banco cria os índices de `boletins` no processo já existente de inicialização.
4. Entre com uma conta administradora e abra **Painel** ou **Histórico**. A primeira abertura executa a consolidação dos logs anteriores.

## Acesso e dados

As rotas `/dashboard/resumo`, `/bo/historico` e `/bo/historico/{id}` exigem perfil administrador no backend. A interface também oculta os links de administração dos usuários policiais. O histórico contém relatos operacionais; mantenha o acesso à conta administrativa e ao banco de dados restrito aos responsáveis autorizados.
