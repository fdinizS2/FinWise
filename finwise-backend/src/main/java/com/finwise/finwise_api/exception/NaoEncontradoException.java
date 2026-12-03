package com.finwise.finwise_api.exception;

/**
 * Registro inexistente ou de outro usuário (HTTP 404).
 * Para dados de outro usuário a resposta é a mesma de "não existe" (RI001/RI006):
 * assim ninguém descobre quais IDs pertencem a outras contas.
 */
public class NaoEncontradoException extends RuntimeException {
    public NaoEncontradoException(String mensagem) {
        super(mensagem);
    }
}
