# Melhoria da IA — artigos penais e histórico

## Arquivo principal

- `backend/routers/bo.py`

## O que mudou

### Artigos penais

- A revisão final não fica mais presa aos artigos indicados pela primeira resposta da IA. Ela refaz a análise usando o catálogo completo do grupo/cidade ativo e pode recuperar artigos omitidos.
- A revisão deve comparar cada fato com os requisitos e limites descritos no próprio cadastro do artigo, sem usar legislação real externa.
- O backend continua validando os códigos: somente artigos que existem no catálogo ativo podem ser retornados.
- Para Pirituba, o Art. 21 — POSSE DE DINHEIRO SUJO só permanece quando há menção explícita a QSJ/dinheiro sujo e um valor informado de até R$ 50.000,00. Valor ausente ou acima do limite remove o artigo mesmo que a IA o sugira.
- A regra de furto de caixa eletrônico para Art. 155§2 continua aplicada somente ao grupo Pirituba.
- A resposta da revisão precisa apresentar justificativa; regras automáticas do servidor também recebem justificativa própria.

### Histórico da ocorrência

- O texto segue o estilo do exemplo fornecido: linguagem operacional, direta e natural, com começo pelo patrulhamento/denúncia, narrativa cronológica do acompanhamento e fechamento pelo desfecho.
- Foram reforçadas as instruções para evitar expressões formais como “deslocou-se”, “constatou o flagrante envolvendo” e “para as providências cabíveis”.
- O histórico não pode inventar COPOM, fundada suspeita, perseguição, direção perigosa, captura, apreensões ou condução quando esses fatos não estiverem informados.

### Tempo de análise

- Padrão Gemini: até 40 segundos por tentativa e até 90 segundos por cadeia de modelos em cada etapa, com raciocínio alto. O backend mantém esses valores como mínimo, mesmo que variáveis antigas do Render estejam configuradas abaixo deles.
- Cloudflare Workers AI, quando configurada como contingência: janela mínima de 55 segundos e limite ampliado no cliente HTTP.
- O preenchimento completo pode demorar mais porque agora há uma segunda análise independente dos artigos.

## Arquivos atualizados nesta entrega

- `backend/routers/bo.py`
- `FORMATACAO_HISTORICO.md`
- `CONFIGURAR_GEMINI_RENDER.md`
- `ATUALIZACAO_SETTINGS_IA_LOGIN.md`
- `memory/SPEC.md`
