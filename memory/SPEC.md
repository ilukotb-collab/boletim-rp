# BO Polícia — SPEC

Gerador de Boletim de Ocorrência para servidor GTA RP (PM, PC, GCM). Uso pessoal, sem login. pt-BR.

## Título do B.O
`{SIGLA} {GUARNIÇÃO} {PREFIXO} - {TIPO}` — SIGLA: PM→BOPM, PC→BOPC, GCM→BOGCM. UNIDADE/PREFIXO: `Guarnição / Prefixo (Moto)`.

## Páginas
- `/` — Topo: "Preenchimento automático com IA" (relato → POST /bo/preencher preenche todo o formulário, cadastra automaticamente itens novos). Seções: guarnição, viatura (filtrada pela guarnição), tipo de ocorrência, data/hora, equipe (5 selects de policiais), local, código penal (busca+checkbox, totais pena/multa/fiança), envolvidos (suspeitos), veículo (filtrado pelos envolvidos) + situação, materiais (qtd + material), histórico IA (flags + relato). Todo select tem botão "+" que abre diálogo de cadastro rápido. Prévia ao vivo em 2 formatos (Discord markdown — padrão — e Texto simples) com Copiar/.txt/Limpar. Artigos selecionados aparecem como chips removíveis acima da lista. B.O não é salvo.
- `/cadastros` — Abas CRUD: Guarnições (nome, corporacao PM|PC|GCM), Viaturas (prefixo*, guarnicao_id, tipo carro|moto, modelo, placa), Policiais (nome*, patente, id_rp), Suspeitos (nome*, rg), Veículos (modelo*, suspeito_id, cor, placa), Situações do veículo (nome*), Tipos de ocorrência (nome*), Materiais (nome*, grupo_id — vazio = item único), Grupos de materiais (nome*). Select de materiais é agrupado por grupo.

## API (/api)
- GET /codigo-penal (estático, 62 artigos) · GET /agora (America/Sao_Paulo)
- CRUD: /guarnicoes, /viaturas, /policiais, /suspeitos, /veiculos, /tipos-ocorrencia, /materiais, /material-grupos, /situacoes-veiculo
- POST /historico/gerar → {historico} · POST /bo/preencher {relato} → PreencherResponse (ids + flags + historico + criados). OpenAI gpt-5.2 via EMERGENT_LLM_KEY; 502 em falha.

## Seed (lib/seed_defaults.py, na subida, só se coleção vazia)
- 29 guarnições (14 PM, 10 PC, 5 GCM), 62 tipos de ocorrência, 3 situações (Apreendido, Não Apreendido, Não Localizado).
- Materiais: 6 grupos (Pistolas, Itens Ilegais, SubMetralhadora, Fuzil, Munições, Drogas) com 19 itens + 4 itens únicos; semeado uma vez (marcador app_meta key=materiais_v2).
- /bo/preencher: veículo do suspeito nunca é copiado da viatura (guarda no backend); nome do policial sem patente.
- Viaturas, policiais, suspeitos, veículos começam vazios.

## Autenticação (custom, NÃO gerenciada pela Emergent)
- Login por usuário + senha (bcrypt), JWT em cookie httpOnly `access_token` (7 dias). Sem cadastro público: só o admin cria usuários em `/usuarios`.
- Roles: `admin` (gerencia usuários) e `policial`. Todas as rotas do B.O exigem login; /api/usuarios exige admin (checado no servidor).
- Admin semeado de ADMIN_USERNAME/ADMIN_PASSWORD (.env) apenas se não existir. Proteções: não remover a si mesmo nem o último admin ativo; 5 erros → bloqueio 15 min.
- Usuário pode trocar a própria senha (menu → Alterar senha). Cadastros (viaturas, suspeitos etc.) são compartilhados entre todos os usuários.
- Credenciais: ver memory/test_credentials.md.
