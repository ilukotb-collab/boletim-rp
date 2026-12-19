# Exclusão de B.O. no Histórico

- A tela Histórico mostra o botão de exclusão somente para contas com perfil `admin`.
- A exclusão exige confirmação antes de enviar a solicitação.
- O backend valida novamente a permissão com `require_admin`; usuários comuns recebem HTTP 403 mesmo que tentem chamar o endpoint diretamente.
- O registro é removido da coleção `boletins`, deixando de aparecer no Histórico e nos indicadores do painel.
- A ação administrativa de exclusão é gravada em `audit_logs`, sem duplicar o texto do boletim no evento de exclusão.
- O histórico e os indicadores são atualizados automaticamente após a exclusão.

## Endpoint

`DELETE /api/bo/historico/{bo_id}`

Resposta de sucesso: `{"ok": true}`.
