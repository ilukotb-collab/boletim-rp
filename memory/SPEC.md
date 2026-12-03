# BOPM Humaitá — SPEC

Gerador de Boletim de Ocorrência (BOPM 3° BPCHQ HUMAITÁ) para servidor GTA RP. Uso pessoal, sem login. pt-BR.

## Páginas
- `/` — Formulário do B.O (cabeçalho/equipe, local, natureza via código penal com busca+checkbox e totais de pena/multa/fiança, envolvidos+veículo, material apreendido, histórico gerado por IA) + prévia ao vivo com Copiar / .txt / Limpar. B.O NÃO é salvo.
- `/cadastros` — CRUD em abas: Viaturas (prefixo*, modelo, placa), Policiais (nome*, patente, id_rp), Suspeitos (nome*, rg, veiculo_modelo, veiculo_cor, veiculo_placa). Policiais/viaturas aparecem como sugestões (datalist) no B.O; suspeitos via botão "Do cadastro".

## API (/api)
- GET /codigo-penal (estático, backend/lib/penal_code.py, 62 artigos)
- GET /agora → {data dd/mm/aaaa, hora HH:MM} America/Sao_Paulo
- CRUD /viaturas, /policiais, /suspeitos (GET, POST, PUT /{id}, DELETE /{id})
- POST /historico/gerar → {historico} via OpenAI gpt-5.2 (EMERGENT_LLM_KEY), 502 em falha

## Seed
Nenhum dado semeado; coleções começam vazias.
