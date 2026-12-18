# Configuração da Cloudflare Workers AI como contingência gratuita

O backend mantém o **Gemini como provedor principal**. Quando os modelos Gemini falharem por indisponibilidade, sobrecarga, erro de configuração ou timeout, o backend tenta automaticamente a Cloudflare Workers AI. A mesma função `_llm` atende tanto `POST /api/bo/preencher` quanto `POST /api/historico/gerar`.

## 1. Criar credenciais na Cloudflare

1. Crie uma conta gratuita em https://dash.cloudflare.com/.
2. Abra **Workers & Pages → AI → Workers AI**.
3. Escolha **Use REST API** e crie um **Workers AI API Token** usando o modelo/permissões sugeridas pela Cloudflare.
4. Copie o **API Token** e o **Account ID** exibidos na página. O Account ID é uma sequência de 32 caracteres.
5. Não coloque essas credenciais no frontend, em arquivos versionados ou em mensagens públicas.

Se criar o token manualmente, a documentação exige permissões **Workers AI - Read** e **Workers AI - Edit**.

## 2. Configurar no Render

Em **Render → Web Service → Environment**, adicione: 

| Key | Value |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | Seu Account ID de 32 caracteres |
| `CLOUDFLARE_API_TOKEN` | Seu token secreto da Cloudflare |
| `CLOUDFLARE_AI_MODEL` | `@cf/zai-org/glm-4.7-flash` |
| `CLOUDFLARE_AI_TIMEOUT_SECONDS` | `22` |
| `GEMINI_TIMEOUT_SECONDS` | `8` |
| `GEMINI_TOTAL_TIMEOUT_SECONDS` | `16` |

Mantenha também `GEMINI_API_KEY`, `GEMINI_MODEL` e `GEMINI_FALLBACK_MODELS`. O Gemini continua sendo tentado primeiro, mas agora o backend limita a tentativa a no máximo dois modelos e passa mais rapidamente à Cloudflare.

## 3. Manter custo zero

Use o plano **Workers Free**. A documentação atual informa uma franquia compartilhada de **10.000 Neurons por dia**, sem custo. Ao esgotar a franquia do plano Free, novas chamadas falham até o reset diário; não é necessário mudar para Workers Paid. Não faça upgrade para um plano pago nem habilite cobrança adicional se o requisito é custo zero.

O modelo `@cf/zai-org/glm-4.7-flash` aparece no catálogo e não está na lista de modelos que exigem plano pago. A Cloudflare informa suporte multilíngue e zero data retention para esse modelo. Como ele tem raciocínio ativado por padrão, o backend agora envia `reasoning_effort: null` e `chat_template_kwargs.enable_thinking: false` para priorizar resposta direta, sem gastar tempo com raciocínio interno. No preenchimento automático, também usa `response_format: {"type":"json_object"}` e valida o JSON antes de aplicar os dados.

## 4. Como conferir se o fallback funcionou

Quando o Gemini falhar e a Cloudflare responder, o Render deverá registrar uma mensagem semelhante a:

```text
Resposta gerada pela contingência Cloudflare Workers AI em 4.2s (modelo @cf/zai-org/glm-4.7-flash)
```

Erros frequentes:

- `401/403`: confira o token e as permissões Workers AI Read/Edit.
- `400`: confira Account ID e o ID do modelo configurado.
- `429`: limite de capacidade ou franquia gratuita diária esgotada. Se a mensagem indicar os 10.000 Neurons, aguarde o reset diário da Cloudflare.
- `408/timeout`: o modelo demorou para responder; o endpoint devolve indisponibilidade após o tempo limite. O backend reduz o raciocínio e o limite de tokens para evitar esperas longas.

**Privacidade:** os textos enviados para a IA são enviados ao provedor que responder. O modelo Cloudflare escolhido indica zero data retention, mas evite enviar dados pessoais reais desnecessários. Neste projeto, use os dados fictícios do ambiente de RP.
