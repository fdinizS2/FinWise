package com.finwise.finwise_api.exception;

import java.util.List;

/**
 * Regra de negócio violada pelos dados enviados (HTTP 400).
 * Carrega a lista de mensagens para o front-end mostrar todas de uma vez.
 */
public class DadosInvalidosException extends RuntimeException {

    private final List<String> erros;

    public DadosInvalidosException(String erro) {
        this(List.of(erro));
    }

    public DadosInvalidosException(List<String> erros) {
        super(String.join(" ", erros));
        this.erros = List.copyOf(erros);
    }

    public List<String> getErros() {
        return erros;
    }
}
