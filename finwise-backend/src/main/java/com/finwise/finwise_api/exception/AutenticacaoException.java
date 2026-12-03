package com.finwise.finwise_api.exception;

/** Login recusado (HTTP 401). */
public class AutenticacaoException extends RuntimeException {
    public AutenticacaoException(String mensagem) {
        super(mensagem);
    }
}
