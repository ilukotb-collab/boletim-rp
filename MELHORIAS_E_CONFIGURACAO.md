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
