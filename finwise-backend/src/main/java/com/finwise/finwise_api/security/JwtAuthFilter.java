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
import java.util.List;

/**
 * Lê o cabeçalho "Authorization: Bearer <token>" e, se o token for válido, identifica o usuário da requisição.
 * O ID do usuário vira o "principal" e os controllers o recebem com @AuthenticationPrincipal Long usuarioId.
 *
 * Não é um @Component de propósito: é criado na SecurityConfig para rodar só dentro da cadeia do Spring Security.
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    private final TokenService tokens;

    public JwtAuthFilter(TokenService tokens) {
        this.tokens = tokens;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String cabecalho = req.getHeader("Authorization");
        if (cabecalho != null && cabecalho.startsWith("Bearer ")
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            tokens.validar(cabecalho.substring(7).trim()).ifPresent(usuarioId -> {
                var auth = new UsernamePasswordAuthenticationToken(usuarioId, null, List.of(new SimpleGrantedAuthority("ROLE_USUARIO")));
                SecurityContextHolder.getContext().setAuthentication(auth);
            });
        }
        chain.doFilter(req, res);
    }
}
