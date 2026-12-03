package com.finwise.finwise_api.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Converte as exceções em respostas JSON com o status HTTP certo, sem expor detalhes internos. */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** 400: campos inválidos nos DTOs (@NotBlank, @Positive...). */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> validacao(MethodArgumentNotValidException ex) {
        Map<String, String> campos = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(e -> campos.putIfAbsent(e.getField(), e.getDefaultMessage()));
        List<String> erros = new ArrayList<>(new LinkedHashMap<>(campos).values().stream().distinct().toList());
        ex.getBindingResult().getGlobalErrors().forEach(e -> erros.add(e.getDefaultMessage()));
        return resposta(HttpStatus.BAD_REQUEST, ApiErrorResponse.of(400, "Dados inválidos", erros, campos));
    }

    /** 400: regra de negócio violada. */
    @ExceptionHandler(DadosInvalidosException.class)
    public ResponseEntity<ApiErrorResponse> dadosInvalidos(DadosInvalidosException ex) {
        return resposta(HttpStatus.BAD_REQUEST, ApiErrorResponse.of(400, "Dados inválidos", ex.getErros(), null));
    }

    /** 400: JSON malformado, tipo de dado errado ou valor de enum inexistente. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> jsonInvalido(HttpMessageNotReadableException ex) {
        return resposta(HttpStatus.BAD_REQUEST, ApiErrorResponse.of(400, "Requisição inválida",
                "Dados em formato inválido. Use números com ponto decimal e datas no padrão AAAA-MM-DD."));
    }

    /** 400: parâmetro da URL faltando ou com formato errado (ex.: ?mes=abc). */
    @ExceptionHandler({MissingServletRequestParameterException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ApiErrorResponse> parametroInvalido(Exception ex) {
        return resposta(HttpStatus.BAD_REQUEST, ApiErrorResponse.of(400, "Requisição inválida", "Parâmetro ausente ou inválido na URL."));
    }

    /** 401: login recusado ou sessão inválida. */
    @ExceptionHandler(AutenticacaoException.class)
    public ResponseEntity<ApiErrorResponse> autenticacao(AutenticacaoException ex) {
        return resposta(HttpStatus.UNAUTHORIZED, ApiErrorResponse.of(401, "Não autenticado", ex.getMessage()));
    }

    /** 404: registro inexistente ou de outro usuário. */
    @ExceptionHandler(NaoEncontradoException.class)
    public ResponseEntity<ApiErrorResponse> naoEncontrado(NaoEncontradoException ex) {
        return resposta(HttpStatus.NOT_FOUND, ApiErrorResponse.of(404, "Não encontrado", ex.getMessage()));
    }

    /** 404: rota que não existe. */
    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorResponse> rotaInexistente(NoResourceFoundException ex) {
        return resposta(HttpStatus.NOT_FOUND, ApiErrorResponse.of(404, "Não encontrado", "Endereço não encontrado na API."));
    }

    /** 405 e 415: método HTTP ou formato do corpo não aceitos. */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> metodo(HttpRequestMethodNotSupportedException ex) {
        return resposta(HttpStatus.METHOD_NOT_ALLOWED, ApiErrorResponse.of(405, "Método não permitido", "Método HTTP não aceito neste endereço."));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> formato(HttpMediaTypeNotSupportedException ex) {
        return resposta(HttpStatus.UNSUPPORTED_MEDIA_TYPE, ApiErrorResponse.of(415, "Formato não suportado", "Envie os dados em JSON (Content-Type: application/json)."));
    }

    /** 409: conflito com dados existentes (e-mail repetido, categoria em uso...). */
    @ExceptionHandler(ConflitoException.class)
    public ResponseEntity<ApiErrorResponse> conflito(ConflitoException ex) {
        return resposta(HttpStatus.CONFLICT, ApiErrorResponse.of(409, "Conflito", ex.getMessage()));
    }

    /** 409: restrição do banco (UNIQUE, FK, CHECK) que escapou das validações. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiErrorResponse> banco(DataIntegrityViolationException ex) {
        log.warn("Restrição do banco violada: {}", ex.getMostSpecificCause().getMessage());
        return resposta(HttpStatus.CONFLICT, ApiErrorResponse.of(409, "Conflito",
                "Não foi possível salvar: os dados conflitam com um registro existente."));
    }

    /** 500: erro inesperado. O detalhe vai só para o log do servidor. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> inesperado(Exception ex) {
        log.error("Erro inesperado", ex);
        return resposta(HttpStatus.INTERNAL_SERVER_ERROR, ApiErrorResponse.of(500, "Erro interno",
                "Ocorreu um erro inesperado no servidor. Tente de novo em instantes."));
    }

    private static ResponseEntity<ApiErrorResponse> resposta(HttpStatus status, ApiErrorResponse corpo) {
        return ResponseEntity.status(status).body(corpo);
    }
}
