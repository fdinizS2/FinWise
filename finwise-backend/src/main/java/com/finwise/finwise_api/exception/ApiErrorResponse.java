package com.finwise.finwise_api.exception;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * Formato único de erro da API.
 * O front-end mostra a lista "erros"; "campos" diz qual campo do formulário tem problema.
 */
public record ApiErrorResponse(
        int status,
        String erro,
        String mensagem,
        List<String> erros,
        Map<String, String> campos,
        OffsetDateTime timestamp) {

    public static ApiErrorResponse of(int status, String erro, String mensagem) {
        return new ApiErrorResponse(status, erro, mensagem, List.of(mensagem), null, OffsetDateTime.now());
    }

    public static ApiErrorResponse of(int status, String erro, List<String> erros, Map<String, String> campos) {
        return new ApiErrorResponse(status, erro, String.join(" ", erros), erros, campos, OffsetDateTime.now());
    }
}
