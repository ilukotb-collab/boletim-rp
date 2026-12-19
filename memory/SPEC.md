# BO Polícia — SPEC

Gerador de Boletim de Ocorrência para servidor GTA RP (PM, PC e GCM). Interface pt-BR, com autenticação por usuário e senha.

## B.O e histórico
- `/` — Prévia ao vivo em formatos Discord e texto simples. O modelo de texto do B.O é mantido; a equipe exibe somente patente e nome do policial, sem ID RP.
- Preenchimento automático por IA: relato → `POST /bo/preencher`; pode preencher cadastros, equipe, natureza, envolvidos, materiais e histórico. Cadastros novos são criados automaticamente e auditados.
- Histórico IA: `POST /historico/gerar`.
- `Limpar Tudo` reinicia o formulário. `Texto Pré-Escrito` carrega o exemplo no campo do relato e `Limpar Preenchimento` limpa esse campo.
- A aplicação não persiste um B.O apenas por montar a prévia. O log de autoria é criado quando o usuário copia ou baixa o B.O, registrando o usuário autenticado, data, origem e texto. O conteúdo do log não é acrescentado ao B.O.
- A opção de incluir totais de pena/multa/fiança começa desmarcada.

## Cadastros e guarnições
- `/cadastros` — CRUD de guarnições, viaturas, policiais, suspeitos, veículos, situações, tipos de ocorrência, materiais e grupos.
- Policiais possuem `guarnicao_id`. A aba `Organizar` permite vincular cada policial à respectiva guarnição; policiais antigos sem vínculo aparecem em `Sem guarnição definida`.
- Guarnições são agrupadas por PM, PC e GCM e podem ser pesquisadas no seletor.
- Regras especiais na geração do B.O:
  - `DEJEM PM`: policiais de todas as guarnições PM; viaturas exclusivamente da guarnição `49º BPM/M`.
  - `DECAP`: policiais de todas as guarnições PC.
  - `RONDA CIDADÃ`: policiais de todas as guarnições GCM.
- A inicialização inclui a guarnição `DEJEM PM` em bases já existentes, sem duplicá-la.

## Logs e permissões
- Toda criação, alteração e exclusão de cadastro gera log com autor, data e dados antes/depois quando aplicável.
- `GET /logs` e `GET /logs/{id}` exigem role `admin`; a página `/logs` só aparece na navegação de administradores.
- O log de B.O guarda texto e autor apenas no registro de auditoria.

## API e IA
- Rotas sob `/api`; o router de B.O exige sessão autenticada.
- IA usa Google Gemini (`GEMINI_API_KEY`). O modelo padrão é `gemini-3.5-flash-lite`, com fallbacks `gemini-3.8-flash` e `gemini-4-hydrogen`. `GEMINI_MODEL` e `GEMINI_FALLBACK_MODELS` permitem personalizar a ordem; IDs vazios, placeholders como `GEMINI_MODEL` e formatos inválidos são ignorados. A geração usa raciocínio alto; `GEMINI_TIMEOUT_SECONDS` tem padrão de 40s por tentativa e `GEMINI_TOTAL_TIMEOUT_SECONDS` tem padrão de 90s por cadeia de modelos. A revisão dos artigos é uma segunda etapa independente que examina todo o código penal ativo.
- O cliente Gemini é reutilizado no processo. As consultas independentes ao MongoDB são paralelizadas, o contexto de cadastros enviado ao modelo é limitado aos itens relevantes, o preenchimento usa saída JSON e baixo nível de raciocínio para reduzir latência. Resposta JSON inválida aciona uma nova tentativa.
- Falhas/timeout da IA retornam mensagens HTTP específicas (502/503/504) para a interface.

## Autenticação
- Login por usuário e senha (bcrypt), JWT em cookie httpOnly `access_token` (7 dias). Sem cadastro público: só o admin cria usuários em `/usuarios`.
- Roles: `admin` e `policial`. Todas as rotas do B.O exigem login; gerenciamento de usuários e leitura dos logs exigem administrador.
- Admin semeado por `ADMIN_USERNAME`/`ADMIN_PASSWORD` apenas se ainda não existir. Usuário pode trocar a própria senha.
