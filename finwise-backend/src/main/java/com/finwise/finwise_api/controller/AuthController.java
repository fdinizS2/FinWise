package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.UsuarioDto;
import com.finwise.finwise_api.service.UsuarioService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Cadastro e login (rotas públicas). Ambos devolvem o token para usar nas outras rotas. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UsuarioService service;

    public AuthController(UsuarioService service) {
        this.service = service;
    }

    @PostMapping("/cadastro")
    @ResponseStatus(HttpStatus.CREATED)
    public UsuarioDto.AuthResposta cadastrar(@RequestBody @Valid UsuarioDto.CadastroRequest req) {
        return service.cadastrar(req);
    }

    @PostMapping("/login")
    public UsuarioDto.AuthResposta entrar(@RequestBody @Valid UsuarioDto.LoginRequest req) {
        return service.entrar(req);
    }
}
