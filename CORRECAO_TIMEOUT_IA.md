# Ajuste dos tempos de análise da IA

A configuração anterior priorizava respostas rápidas, com janelas curtas que podiam interromper o Gemini e a Cloudflare antes de concluir a análise. Nesta versão, a prioridade passa a ser a qualidade do preenchimento e a conferência dos artigos penais.

## Configuração atual do backend

| Etapa | Padrão | Limite máximo
|---|---:|---:|
| Timeout por tentativa Gemini | 40 segundos | 60 segundos |
| Janela total da cadeia Gemini | 90 segundos | 120 segundos |
| Cloudflare Workers AI | 55 segundos | 75 segundos |

O Gemini continua com raciocínio alto. A geração automática do B.O. passa por uma análise inicial e por uma revisão penal independente que examina o catálogo completo da cidade/grupo ativo. Por isso, o tempo total pode aumentar: a revisão tem como objetivo recuperar artigos omitidos e remover enquadramentos sem suporte nos fatos.

## Variáveis recomendadas no Render

| Key | Value |
|---|---|
| `GEMINI_TIMEOUT_SECONDS` | `40` |
| `GEMINI_TOTAL_TIMEOUT_SECONDS` | `90` |
| `CLOUDFLARE_AI_TIMEOUT_SECONDS` | `55` |
| `CLOUDFLARE_AI_MODEL` | `@cf/zai-org/glm-4.7-flash` |

Mantenha também `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN`, conforme os provedores que já usa.

## Validação

A sintaxe do backend deve ser conferida com `python -m compileall backend`. Uma inferência real e a conexão ao banco precisam ser testadas após o deploy, usando as credenciais configuradas no Render.
