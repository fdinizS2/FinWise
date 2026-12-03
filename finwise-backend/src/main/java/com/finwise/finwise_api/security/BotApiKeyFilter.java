package com.finwise.finwise_api.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

/**
 * Autentica o bot do WhatsApp nos endpoints /api/bot/** pelo cabeçalho "X-Api-Key".
 * O bot é um serviço, não uma pessoa: ele não faz login, usa uma chave secreta compartilhada.
 * Com a chave vazia na configuração, os endpoints do bot ficam desligados (sempre 401).
 */
public class BotApiKeyFilter extends OncePerRequestFilter {

    public static final String CABECALHO = "X-Api-Key";
    private final byte[] chave;

    public BotApiKeyFilter(String chave) {
        this.chave = chave == null ? new byte[0] : chave.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest req) {
        return !req.getRequestURI().startsWith(req.getContextPath() + "/api/bot/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String recebida = req.getHeader(CABECALHO);
        if (chave.length > 0 && recebida != null
                && MessageDigest.isEqual(chave, recebida.getBytes(StandardCharsets.UTF_8))) {
            var auth = new UsernamePasswordAuthenticationToken("finwise-bot", null, List.of(new SimpleGrantedAuthority("ROLE_BOT")));
            SecurityContextHolder.getContext().setAuthentication(auth);
        }
        chain.doFilter(req, res);
    }
}
