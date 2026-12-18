# Atualização — IA, Login e Settings

## O que foi alterado

### Análise dos artigos penais
- A IA recebe exclusivamente o código penal do grupo/cidade selecionado na tela de geração do B.O.
- As instruções agora exigem comparar o fato com o número, o nome e os detalhes/requisitos de cada artigo, respeitar limites de quantidade e valor, diferenciar crimes parecidos e justificar cada enquadramento com um fato concreto.
- O modelo trabalha com nível de raciocínio alto e mais tempo disponível: `GEMINI_TOTAL_TIMEOUT_SECONDS` tem padrão de 55 segundos (limitado a 50–60) e cada tentativa Gemini tem padrão de 25 segundos (limitado a 18–30). Os limites continuam existindo para evitar que uma requisição fique presa indefinidamente.
- O servidor valida novamente os códigos devolvidos e descarta qualquer artigo que não exista no grupo ativo.
- Regras específicas de Pirituba continuam isoladas desse grupo: furto de caixa eletrônico usa Art. 155§2; dinheiro sujo/QSJ de até R$ 50.000,00 inclui Art. 21. Um valor acima do limite remove o Art. 21. Essas regras não são aplicadas a outras cidades.

### Histórico da ocorrência
- O texto foi ajustado para linguagem direta e natural, em 2 ou 3 parágrafos curtos, seguindo o modelo fornecido.
- O histórico deve narrar denúncia/local, veículo e envolvidos quando informados; depois ordem de parada e acompanhamento; por fim captura, materiais e condução quando esses fatos existirem.
- A IA não deve inventar COPOM, fundada suspeita, alta velocidade, risco a pedestres, colisões, capotamento, algemas, apreensões ou qualquer outro acontecimento ausente do relato.

### Login
- O frontend usa `/api` no mesmo domínio, aproveitando o rewrite já configurado em `frontend/vercel.json` para encaminhar à API no Render. Isso evita depender de cookie de autenticação de terceiro.
- Após o POST de login, a tela consulta `/auth/me` antes de navegar para o sistema. Se o cookie não tiver sido aceito, o login apresenta o erro em vez de aparentar que entrou.
- `VITE_API_URL` não é mais utilizado pelo frontend; mantenha o acesso da API pelo rewrite de `/api`.

### Settings (somente administradores)
- Nova rota `/settings` com abas **Código Penal**, **Logs** e **Usuários**.
- Logs e Usuários deixam de aparecer como opções independentes no menu principal e ficam dentro de Settings. As rotas antigas continuam funcionando para compatibilidade.
- O primeiro grupo é **Pirituba**, criado automaticamente com o código penal que já estava no projeto. A inicialização é idempotente e não apaga grupos existentes.
- É possível criar outras cidades/grupos, alternar entre eles, renomear ou excluir grupos (mantendo ao menos um grupo), cadastrar/editar/remover artigos individualmente e importar um bloco de notas.
- A importação com IA aceita texto colado ou arquivo `.txt`, `.md` e `.csv`. Por padrão, mescla/atualiza artigos pelo número; a opção **Substituir** troca a lista inteira do grupo. Revise o resultado após importar.

## Publicação

1. Envie as alterações do diretório `backend/` para o serviço do Render e faça o deploy do backend.
2. Envie as alterações do diretório `frontend/` para o projeto da Vercel e faça o deploy do frontend.
3. Confirme que `frontend/vercel.json` continua encaminhando `/api/:path*` para `https://boletim-rp.onrender.com/api/:path*`.
4. No Render, mantenha as credenciais que já usa (`GEMINI_API_KEY` e/ou credenciais da Cloudflare Workers AI) e a conexão do MongoDB. Não é necessário criar uma variável `VITE_API_URL` para o frontend.
5. Depois do deploy, entre novamente e teste: login sem atualizar a página, troca de cidade na geração do B.O, enquadramento de artigos, Settings e importação de código penal.

## Limites do teste nesta entrega

A sintaxe do backend foi validada com `compileall` e a lógica determinística de enquadramento foi testada isoladamente. O ambiente de edição não tem as dependências de produção (`motor`, `passlib` e `google-genai`) nem `node_modules`; portanto, não foi possível executar uma chamada real à IA, conectar ao MongoDB ou concluir o build/typecheck real do frontend aqui. Esses testes precisam ser confirmados após instalar as dependências e publicar.

## Cadastros vinculados por cidade

A seleção de cidade do Código Penal agora é compartilhada com a tela Cadastros e com a geração do B.O.

- **Todas as cidades:** Guarnições, Situações do veículo, Tipos de ocorrência, Materiais, Grupos de materiais, Patentes/classes/cargos.
- **Por cidade:** Viaturas, Policiais, Suspeitos, Veículos e Organizar.

As rotas da API filtram e validam o `cidade_id` em cada leitura, criação, alteração e exclusão dos quatro cadastros exclusivos. A IA de preenchimento também consulta apenas os registros exclusivos da cidade ativa. A organização de policiais continua vinculada às guarnições compartilhadas.

Na inicialização do backend, registros antigos sem `cidade_id` são associados ao grupo Pirituba. Registros já vinculados a uma cidade são preservados. Uma cidade não pode ser excluída enquanto ainda possuir registros exclusivos, evitando dados órfãos.

Consulte `CADASTROS_POR_CIDADE.md` para a divisão completa e o comportamento da migração.
