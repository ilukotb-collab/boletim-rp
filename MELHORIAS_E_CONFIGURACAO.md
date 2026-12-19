# Melhorias do BO Polícia — dezembro de 2026

## O que mudou

- A prévia do B.O. agora usa `RG:` no bloco `ENVOLVIDO(S)`, nos formatos Discord e Texto simples.
- O cadastro de policiais agora organiza as classificações por corporação e guarnição:
  - PM: Oficiais, Praças especiais e Praças.
  - PC: Classes e Cargos.
  - GCM: Classes e comando.
- Foi criado o cadastro **Patentes, classes e cargos** em Cadastros. Nele é possível adicionar, editar e excluir classificações, escolhendo corporação, grupo e ordem de exibição.
- O cadastro do policial permite selecionar uma classificação da corporação da guarnição. Também é possível digitar uma classificação personalizada.
- A tela de login agora permite solicitar acesso com nome, usuário e senha. A conta não é criada até que um administrador aprove o pedido.
- Em **Usuários**, administradores veem as solicitações pendentes e podem aprovar ou rejeitar. Contas aprovadas recebem perfil Policial.
- Solicitações aprovadas/rejeitadas são registradas nos Logs administrativos.
- Ao sair, o site volta para `/`. A aplicação mostra o login nessa rota quando não há sessão.
- O `frontend/vercel.json` recebeu fallback SPA para que rotas como `/login` não retornem página inexistente em acesso direto ou atualização.

## Implantação

1. Atualize o repositório com os arquivos deste pacote.
2. Publique o backend no Render. No próximo início, `seed_defaults()` cria a hierarquia inicial se a nova coleção estiver vazia. Não é necessário apagar ou recriar o banco.
3. Publique o frontend na Vercel para aplicar o `vercel.json` atualizado e a nova interface.
4. Entre como administrador, abra **Usuários** e aprove ou rejeite as solicitações recebidas.
5. Em **Cadastros → Patentes, classes e cargos**, ajuste livremente a hierarquia conforme as regras do servidor RP.

## Segurança e dados

- A rota de solicitação é pública, mas somente registra um pedido pendente.
- A senha da solicitação é armazenada com hash bcrypt; o endpoint administrativo não retorna o hash.
- A aprovação sempre cria o usuário como `policial`, sem permitir que o solicitante escolha o perfil administrador.
- A listagem e a aprovação/rejeição de solicitações exigem sessão de administrador.
- As solicitações são guardadas na coleção MongoDB `registration_requests`; classificações ficam em `hierarquia_policiais`.


## Melhorias adicionais — revisão de dezembro de 2026

- O preenchimento automático agora faz uma segunda etapa de revisão dos artigos propostos, usando somente o código penal cadastrado para a cidade ativa. A revisão não pode adicionar códigos novos; pode apenas manter ou rejeitar os artigos sugeridos na primeira análise.
- A justificativa factual de cada artigo confirmado é exibida no formulário para facilitar a conferência pelo policial. Se a revisão adicional falhar, nenhum artigo é selecionado automaticamente e os demais campos do B.O continuam sendo preenchidos.
- A aplicação deixou de manter artigos da ocorrência anterior quando uma nova análise não confirma enquadramentos, evitando que a seleção antiga contamine o novo boletim.
- Os campos de ordem de parada, fuga, direção perigosa, colisões, capotamento, fuga a pé, resistência e disparos começam desmarcados. O desfecho começa como **Não informado**, sem presumir captura ou condução à delegacia.
- O histórico deixou de usar um exemplo com fatos concretos fictícios que poderiam influenciar a geração. A instrução agora prioriza o relato e os campos efetivamente preenchidos.
- A regra local de dinheiro sujo só sugere o Art. 21 quando o relato informa um valor identificável de até R$ 50.000,00; sem valor explícito, não faz a seleção automática.
- O download TXT agora mantém o arquivo disponível até o navegador iniciar a transferência, utiliza nome de arquivo sanitizado e grava UTF-8 com BOM para preservar acentos em editores compatíveis.

**Observação sobre a IA:** a segunda revisão exige uma chamada adicional ao provedor de IA quando a primeira análise sugere artigos. Isso aumenta o tempo de processamento e o consumo de cota, em troca de uma conferência mais conservadora. Os artigos continuam sujeitos à revisão humana e às regras efetivas do servidor RP.
