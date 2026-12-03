package com.finwise.finwise_api.controller;

import com.finwise.finwise_api.dto.BotDto;
import com.finwise.finwise_api.service.BotService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Endpoints para o bot do WhatsApp (finwise-bot). Exigem o cabeçalho X-Api-Key com a chave do bot.
 * O navegador nunca chama estas rotas.
 */
@RestController
@RequestMapping("/api/bot")
public class BotController {

    private final BotService service;

    public BotController(BotService service) {
        this.service = service;
    }

    /** Registra um lançamento já interpretado pelo bot. 201 = criado; 200 = mensagem repetida, nada novo (RI003). */
    @PostMapping("/lancamentos")
    public ResponseEntity<BotDto.LancamentoResposta> lancar(@RequestBody @Valid BotDto.LancamentoRequest req) {
        BotDto.LancamentoResposta r = service.lancar(req);
        return ResponseEntity.status(r.duplicada() ? HttpStatus.OK : HttpStatus.CREATED).body(r);
    }

    /** Saldo do mês, últimos lançamentos e categorias do dono do telefone. */
    @GetMapping("/resumo")
    public BotDto.ResumoResposta resumo(@RequestParam String telefone) {
        return service.resumo(telefone);
    }
}
