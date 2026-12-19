# Configuração da IA no Render

O log mais recente mostrou que o serviço estava chamando `models/GEMINI_MODEL`, ou seja, o texto `GEMINI_MODEL` foi usado como ID literal do modelo. O código agora reconhece e ignora esse placeholder, e mantém uma cadeia de modelos válidos.

## Variáveis recomendadas

Em **Render → seu Web Service → Environment**, configure:

| Key | Value |
|---|---|
| `GEMINI_API_KEY` | sua chave atual do Google AI Studio |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.8-flash,gemini-4-hydrogen` |
| `GEMINI_TIMEOUT_SECONDS` | `40` |
| `GEMINI_TOTAL_TIMEOUT_SECONDS` | `90` |

**Atenção:** `GEMINI_MODEL` é o nome da variável (Key). O Value precisa ser um ID de modelo, por exemplo `gemini-3.5-flash-lite`. Nunca coloque `GEMINI_MODEL` no campo Value. Não inclua aspas.

Se o Render já tiver `GEMINI_MODEL` com Value `GEMINI_MODEL`, pode corrigir para `gemini-3.5-flash-lite` ou apagar essa variável para o backend aplicar o padrão. O código também ignora esse placeholder automaticamente.

Depois de salvar, faça um **Manual Deploy → Deploy latest commit**. Não altere nem compartilhe a chave da API em logs ou mensagens.


## Tempo de análise e revisão penal

O backend usa nível de raciocínio alto e reserva mais tempo para a resposta. A configuração padrão é de até 40 segundos por tentativa Gemini e até 90 segundos para a cadeia de modelos de cada etapa. A revisão penal é uma segunda análise independente e pode executar uma nova chamada à IA depois do preenchimento inicial. O tempo total do B.O. pode, portanto, ser maior do que uma chamada simples. Os valores configurados no Render são limitados pelo backend para evitar requisições sem fim.
