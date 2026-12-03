-- O bot do WhatsApp foi substituído pelo assistente dentro do site, que usa o login normal.
-- Saem: a tabela de mensagens do WhatsApp, o vínculo das transações com ela e o telefone do usuário.
-- Os lançamentos que vieram do WhatsApp continuam no banco; só perdem a marca de origem.
-- Roda igual no PostgreSQL e no H2 (modo PostgreSQL). As restrições caem antes das colunas.

ALTER TABLE transacao DROP CONSTRAINT IF EXISTS fk_transacao_interacao;
ALTER TABLE transacao DROP COLUMN IF EXISTS interacao_whatsapp_id;

DROP TABLE IF EXISTS interacao_whatsapp;

ALTER TABLE usuario DROP CONSTRAINT IF EXISTS uk_usuario_telefone;
ALTER TABLE usuario DROP COLUMN IF EXISTS telefone;
