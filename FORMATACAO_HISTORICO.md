# Formatação do histórico da ocorrência

Esta atualização melhora a redação e a apresentação do histórico gerado por IA.

## Alterações

- O prompt pede de 2 a 3 parágrafos curtos, separados por uma linha em branco.
- A narrativa é organizada cronologicamente: acionamento/local/equipe; abordagem e acompanhamento; captura e desfecho.
- A IA recebe instruções explícitas para não inventar fatos, suspeitas, algemas, riscos, colisões, capotamentos ou apreensões que não estejam no relato.
- A redação deve usar sujeito claro, concordância correta e expressões naturais, evitando construções como "fuga em alta contra a equipe".
- O backend normaliza a resposta e divide automaticamente respostas que chegam como um único bloco em 2 ou 3 parágrafos, quando há frases suficientes.
- A mesma formatação é aplicada à geração de histórico e ao histórico produzido pelo preenchimento automático.
- As quebras de parágrafo são preservadas na prévia e no texto copiado/baixado do B.O.

## Validação

- `python -m py_compile backend/routers/bo.py`
- `python -m compileall -q backend`
- Teste isolado de `_formatar_historico` com um exemplo de cinco frases: resultado em três parágrafos; teste de preservação de parágrafos existentes.

Não foi realizada uma chamada real aos provedores de IA, pois as credenciais do Render/Cloudflare não estão disponíveis neste ambiente.
