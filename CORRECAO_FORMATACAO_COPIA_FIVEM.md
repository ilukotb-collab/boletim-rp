# Correção da formatação ao copiar Texto para FiveM

A cópia do formato **Texto para FiveM** agora grava dois formatos na área de transferência:

- `text/html`: mantém título, cabeçalhos, rótulos em negrito e espaçamento, com fundo sempre transparente (sem levar o azul/escuro da prévia).
- `text/plain`: alternativa compatível com campos de texto comuns; mantém cabeçalhos e converte os rótulos dos campos para MAIÚSCULAS para preservar a hierarquia visual quando o destino não aceita rich text.

A mesma lógica é aplicada ao botão **Copiar B.O** e ao `Ctrl+C` quando o usuário seleciona texto na prévia.

**Observação de compatibilidade:** o negrito real só aparece quando o campo de destino aceita conteúdo HTML/rich text. Campos de texto simples do FiveM recebem a alternativa `text/plain`; nesses campos, a ênfase fica nas letras maiúsculas e nos separadores, porque texto puro não transporta negrito.

Arquivo alterado: `frontend/src/pages/BoBuilder.tsx`.
