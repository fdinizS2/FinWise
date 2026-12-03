package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.TransacaoDto;
import com.finwise.finwise_api.entity.TipoTransacao;
import com.finwise.finwise_api.service.TransacaoService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/** Receitas (tipo ENTRADA) e despesas (tipo GASTO) do usuário logado. */
@RestController
@RequestMapping("/api/transacoes")
public class TransacaoController {

    private final TransacaoService service;

    public TransacaoController(TransacaoService service) {
        this.service = service;
    }

    /** Filtros opcionais: ?tipo=GASTO&de=2026-12-01&ate=2026-12-31 */
    @GetMapping
    public List<TransacaoDto.Resposta> listar(@AuthenticationPrincipal Long usuarioId,
                                              @RequestParam(required = false) TipoTransacao tipo,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return service.listar(usuarioId, tipo, de, ate);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TransacaoDto.Resposta criar(@AuthenticationPrincipal Long usuarioId, @RequestBody @Valid TransacaoDto.Request req) {
        return service.criar(usuarioId, req);
    }

    @PutMapping("/{id}")
    public TransacaoDto.Resposta atualizar(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id,
                                           @RequestBody @Valid TransacaoDto.Request req) {
        return service.atualizar(usuarioId, id, req);
    }

    /** Marcar como paga/recebida ou voltar para pendente: {"concluida": true} */
    @PatchMapping("/{id}/situacao")
    public TransacaoDto.Resposta situacao(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id,
                                          @RequestBody @Valid TransacaoDto.SituacaoRequest req) {
        return service.alterarSituacao(usuarioId, id, req.concluida());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id) {
        service.excluir(usuarioId, id);
    }
}
