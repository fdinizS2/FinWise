package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dominio.PremissasMercado;
import com.finwise.finwise_api.dto.SimulacaoDto;
import com.finwise.finwise_api.service.SimulacaoService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/simulacoes")
public class SimulacaoController {

    private final SimulacaoService service;

    public SimulacaoController(SimulacaoService service) {
        this.service = service;
    }

    /** Taxas de referência (Selic, CDI, IPCA, TR) para preencher o formulário. */
    @GetMapping("/premissas")
    public PremissasMercado premissas() {
        return service.premissas();
    }

    @GetMapping
    public List<SimulacaoDto.Resumo> listar(@AuthenticationPrincipal Long usuarioId) {
        return service.listar(usuarioId);
    }

    /** Calcula e salva no histórico. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SimulacaoDto.Resposta criar(@AuthenticationPrincipal Long usuarioId, @RequestBody @Valid SimulacaoDto.Request req) {
        return service.criar(usuarioId, req);
    }

    /** Recalcula uma simulação do histórico com dados novos, gravando por cima. */
    @PutMapping("/{id}")
    public SimulacaoDto.Resposta atualizar(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id,
                                           @RequestBody @Valid SimulacaoDto.Request req) {
        return service.atualizar(usuarioId, id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id) {
        service.excluir(usuarioId, id);
    }
}
