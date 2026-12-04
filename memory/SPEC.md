# BO Polícia — SPEC

Gerador de Boletim de Ocorrência para servidor GTA RP (PM, PC, GCM). Uso pessoal, sem login. pt-BR.

## Título do B.O
`{SIGLA} {GUARNIÇÃO} {PREFIXO} - {TIPO}` — SIGLA: PM→BOPM, PC→BOPC, GCM→BOGCM. UNIDADE/PREFIXO: `Guarnição / Prefixo (Moto)`.

## Páginas
- `/` — Topo: "Preenchimento automático com IA" (relato → POST /bo/preencher preenche todo o formulário, cadastra automaticamente itens novos). Seções: guarnição, viatura (filtrada pela guarnição), tipo de ocorrência, data/hora, equipe (5 selects de policiais), local, código penal (busca+checkbox, totais pena/multa/fiança), envolvidos (suspeitos), veículo (filtrado pelos envolvidos) + situação, materiais (qtd + material), histórico IA (flags + relato). Todo select tem botão "+" que abre diálogo de cadastro rápido. Prévia ao vivo com Copiar/.txt/Limpar. B.O não é salvo.
- `/cadastros` — Abas CRUD: Guarnições (nome, corporacao PM|PC|GCM), Viaturas (prefixo*, guarnicao_id, tipo carro|moto, modelo, placa), Policiais (nome*, patente, id_rp), Suspeitos (nome*, rg), Veículos (modelo*, suspeito_id, cor, placa), Tipos de ocorrência (nome*), Materiais (nome*).

## API (/api)
- GET /codigo-penal (estático, 62 artigos) · GET /agora (America/Sao_Paulo)
- CRUD: /guarnicoes, /viaturas, /policiais, /suspeitos, /veiculos, /tipos-ocorrencia, /materiais
- POST /historico/gerar → {historico} · POST /bo/preencher {relato} → PreencherResponse (ids + flags + historico + criados). OpenAI gpt-5.2 via EMERGENT_LLM_KEY; 502 em falha.

## Seed (lib/seed_defaults.py, na subida, só se coleção vazia)
- 29 guarnições (14 PM, 10 PC, 5 GCM), 62 tipos de ocorrência (crimes do código penal), 15 materiais.
- Viaturas, policiais, suspeitos, veículos começam vazios.
