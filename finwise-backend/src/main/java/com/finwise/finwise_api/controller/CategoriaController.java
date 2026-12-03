package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.CategoriaDto;
import com.finwise.finwise_api.service.CategoriaService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/categorias")
public class CategoriaController {

    private final CategoriaService service;

    public CategoriaController(CategoriaService service) {
        this.service = service;
    }

    /** Categorias padrão + as criadas pelo usuário. */
    @GetMapping
    public List<CategoriaDto.Resposta> listar(@AuthenticationPrincipal Long usuarioId) {
        return service.listar(usuarioId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CategoriaDto.Resposta criar(@AuthenticationPrincipal Long usuarioId, @RequestBody @Valid CategoriaDto.Request req) {
        return service.criar(usuarioId, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@AuthenticationPrincipal Long usuarioId, @PathVariable Long id) {
        service.excluir(usuarioId, id);
    }
}
