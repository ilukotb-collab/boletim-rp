# Correção da cópia do Texto para FiveM

A prévia do Texto para FiveM mantém a aparência do site (fundo escuro, títulos, campos destacados e divisórias).

A cópia foi ajustada para que o conteúdo enviado ao jogo seja somente texto puro:
- O botão **Copiar B.O** usa `navigator.clipboard.writeText` com texto sem estilos.
- Ao selecionar linhas na prévia e usar Ctrl+C, o evento de cópia remove o HTML/estilos e escreve somente `text/plain`.
- O download `.txt` continua sem cores ou fundos, pois arquivos TXT não carregam formatação visual.

Arquivo alterado: `frontend/src/pages/BoBuilder.tsx`.
