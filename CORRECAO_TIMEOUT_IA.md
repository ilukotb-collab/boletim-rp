# Correção de lentidão na contingência de IA

Esta revisão corrige o cenário observado nos logs de 18/12/2026: os modelos Gemini retornavam 503/timeout e a chamada Cloudflare Workers AI ultrapassava o limite de 22 segundos.

## O que mudou

- GLM-4.7-Flash: desativa o raciocínio interno com `reasoning_effort: null` e `chat_template_kwargs.enable_thinking: false`.
- Preenchimento automático: ativa `response_format: {"type":"json_object"}` e mantém a validação do JSON no backend.
- Limites de saída: 1.600 tokens para preenchimento estruturado e 800 para histórico.
- Gemini: tenta no máximo dois modelos por requisição, com timeout por modelo limitado a 10 segundos e janela total limitada a 20 segundos.
- Cloudflare: mantém timeout configurável entre 8 e 25 segundos e registra a duração da chamada quando responde ou expira.

## Variáveis recomendadas no Render

| Key | Value |
|---|---|
| `GEMINI_TIMEOUT_SECONDS` | `8` |
| `GEMINI_TOTAL_TIMEOUT_SECONDS` | `16` |
| `CLOUDFLARE_AI_TIMEOUT_SECONDS` | `22` |
| `CLOUDFLARE_AI_MODEL` | `@cf/zai-org/glm-4.7-flash` |

Mantenha também `GEMINI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN`.

## Validação feita

- Compilação sintática de todos os arquivos Python do backend.
- Simulação da chamada Cloudflare com resposta de teste para verificar os parâmetros de baixa latência e JSON Mode.
- Simulação da chamada de histórico para verificar o limite de saída reduzido.

Não foi feita inferência real, porque esta execução não tem acesso às credenciais privadas do Render/Cloudflare. A velocidade real deve ser confirmada após o deploy.
