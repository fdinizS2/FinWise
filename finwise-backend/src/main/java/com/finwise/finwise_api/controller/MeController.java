package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.UsuarioDto;
import com.finwise.finwise_api.service.UsuarioService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Dados do usuário logado. "me" = sempre o dono do token, nunca outro usuário (RN001). */
@RestController
@RequestMapping("/api/me")
public class MeController {

    private final UsuarioService service;

    public MeController(UsuarioService service) {
        this.service = service;
    }

    @GetMapping
    public UsuarioDto.Resposta buscar(@AuthenticationPrincipal Long usuarioId) {
        return service.buscar(usuarioId);
    }

    @PutMapping
    public UsuarioDto.Resposta atualizar(@AuthenticationPrincipal Long usuarioId, @RequestBody @Valid UsuarioDto.PerfilRequest req) {
        return service.atualizarPerfil(usuarioId, req);
    }

    /** Perfil de investidor e se já viu a apresentação inicial. */
    @PatchMapping("/preferencias")
    public UsuarioDto.Resposta preferencias(@AuthenticationPrincipal Long usuarioId, @RequestBody @Valid UsuarioDto.PreferenciasRequest req) {
        return service.atualizarPreferencias(usuarioId, req);
    }
}
