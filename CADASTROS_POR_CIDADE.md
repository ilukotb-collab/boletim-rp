# Cadastros compartilhados e por cidade

## Como funciona

A cidade ativa é o mesmo grupo selecionado em **Settings → Código Penal** e na geração do B.O. A seleção também aparece no topo de **Cadastros** e é sincronizada entre as telas.

### Compartilhados entre todas as cidades
- Guarnições
- Situações do veículo
- Tipos de ocorrência
- Materiais
- Grupos de materiais
- Patentes, classes e cargos

### Exclusivos da cidade selecionada
- Viaturas
- Policiais
- Suspeitos
- Veículos
- Organizar (vínculo de policiais às guarnições)

A API exige o identificador da cidade nas leituras, criações, alterações e exclusões dos cadastros exclusivos. Isso impede que registros de uma cidade apareçam ou sejam alterados em outra. O preenchimento automático do B.O também usa apenas os cadastros exclusivos da cidade ativa.

## Migração de dados existentes

Na primeira inicialização com esta versão, os registros legados de viaturas, policiais, suspeitos e veículos que ainda não possuírem `cidade_id` serão associados ao grupo **Pirituba**. Registros que já possuam uma cidade não serão alterados. Os cadastros compartilhados não são duplicados.

## Exclusão de cidades

Uma cidade não pode ser excluída enquanto tiver viaturas, policiais, suspeitos ou veículos cadastrados. Isso evita deixar dados órfãos. Remova os cadastros exclusivos da cidade antes de excluir o grupo, caso realmente necessário.

## Publicação

Depois de atualizar o repositório GitHub, faça o deploy do backend no Render e do frontend na Vercel (ou aguarde os deploys automáticos). Não é necessário criar novas variáveis de ambiente. A migração acontece automaticamente no início do backend.
