package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.DashboardDto;
import com.finwise.finwise_api.service.ConsolidadoService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final ConsolidadoService service;

    public DashboardController(ConsolidadoService service) {
        this.service = service;
    }

    /** Painel do mês: ?mes=2026-12 (sem o parâmetro, usa o mês atual). */
    @GetMapping
    public DashboardDto.Resposta painel(@AuthenticationPrincipal Long usuarioId, @RequestParam(required = false) String mes) {
        return service.painel(usuarioId, mes);
    }
}
