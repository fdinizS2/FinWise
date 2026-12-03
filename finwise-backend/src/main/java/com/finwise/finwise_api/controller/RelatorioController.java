package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.RelatorioDto;
import com.finwise.finwise_api.service.RelatorioService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/relatorios")
public class RelatorioController {

    private final RelatorioService service;

    public RelatorioController(RelatorioService service) {
        this.service = service;
    }

    @GetMapping
    public List<RelatorioDto.Resposta> listar(@AuthenticationPrincipal Long usuarioId) {
        return service.listar(usuarioId);
    }

    /** Gera o relatório de um período: {"de": "2026-10", "ate": "2026-12"} */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RelatorioDto.Resposta gerar(@AuthenticationPrincipal Long usuarioId, @RequestBody @Valid RelatorioDto.Request req) {
        return service.gerar(usuarioId, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id) {
        service.excluir(usuarioId, id);
    }
}
