-- Categorias padrão do sistema (usuario_id nulo): aparecem para todos os usuários.
-- São as mesmas que o front-end usava antes da API.
INSERT INTO categoria_transacao (usuario_id, descricao, tipo) VALUES
    (NULL, 'Salário', 'ENTRADA'),
    (NULL, 'Rendimentos', 'ENTRADA'),
    (NULL, 'Alimentação', 'GASTO'),
    (NULL, 'Moradia', 'GASTO'),
    (NULL, 'Transporte', 'GASTO'),
    (NULL, 'Lazer', 'GASTO'),
    (NULL, 'Saúde', 'GASTO');
