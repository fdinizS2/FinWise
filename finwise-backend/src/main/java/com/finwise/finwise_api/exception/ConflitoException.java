package com.finwise.finwise_api.exception;

/** Operação que conflita com dados existentes, ex.: e-mail já cadastrado (HTTP 409). */
public class ConflitoException extends RuntimeException {
    public ConflitoException(String mensagem) {
        super(mensagem);
    }
}
