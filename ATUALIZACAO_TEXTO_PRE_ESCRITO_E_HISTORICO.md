# Atualização — Texto Pré-Escrito e Histórico da Ocorrência

## Preenchimento automático com IA

O botão **Texto Pré-Escrito** agora carrega um relato de exemplo com a guarnição COE, viatura Hilux 94003, equipe, denúncia de furto qualificado, veículo Uno preto, fuga, capotamento, envolvidos, RGs e materiais informados. O conteúdo foi revisado para corrigir ortografia, acentuação, concordância e pontuação, mantendo os mesmos fatos fornecidos.

## Histórico da ocorrência

A instrução da IA foi atualizada para gerar, preferencialmente, três parágrafos de tamanho moderado e um relato um pouco mais completo (cerca de 100 a 150 palavras quando houver fatos suficientes). A linguagem continua simples e operacional, sem formalismo excessivo. A IA também recebeu instruções explícitas para revisar concordância, ortografia, acentuação e pontuação.

A regra de fidelidade foi preservada: não inventar COPOM, ordem de parada, perseguição, colisão, capotamento, captura, algemas, materiais ou condução quando esses fatos não estiverem no relato ou nos campos. Se houver poucos fatos, o histórico deve permanecer menor em vez de preencher espaço com suposições.

## Arquivos alterados

- `frontend/src/pages/BoBuilder.tsx`
- `backend/routers/bo.py`
