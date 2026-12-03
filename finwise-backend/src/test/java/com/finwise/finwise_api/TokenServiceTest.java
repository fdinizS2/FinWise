package com.finwise.finwise_api;

import com.finwise.finwise_api.security.TokenService;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TokenServiceTest {

    private static final String SEGREDO = "uma-chave-de-teste-com-mais-de-32-caracteres";
    private final Clock agora = Clock.fixed(Instant.parse("2026-12-02T12:00:00Z"), ZoneOffset.UTC);

    @Test
    void tokenValidoDevolveOUsuario() {
        TokenService s = new TokenService(SEGREDO, Duration.ofHours(1), agora);
        assertThat(s.validar(s.gerar(42))).contains(42L);
    }

    @Test
    void tokenAlteradoOuDeOutraChaveEhRecusado() {
        TokenService s = new TokenService(SEGREDO, Duration.ofHours(1), agora);
        String token = s.gerar(42);
        String[] p = token.split("\\.");
        String outroUsuario = java.util.Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"sub\":\"43\",\"iat\":1,\"exp\":9999999999}".getBytes());
        assertThat(s.validar(p[0] + "." + outroUsuario + "." + p[2])).isEmpty();
        assertThat(new TokenService(SEGREDO + "x", Duration.ofHours(1), agora).validar(token)).isEmpty();
        assertThat(s.validar("lixo")).isEmpty();
        assertThat(s.validar(null)).isEmpty();
    }

    @Test
    void tokenVencidoEhRecusado() {
        String token = new TokenService(SEGREDO, Duration.ofHours(1), agora).gerar(42);
        Clock depois = Clock.offset(agora, Duration.ofHours(2));
        assertThat(new TokenService(SEGREDO, Duration.ofHours(1), depois).validar(token)).isEmpty();
    }

    @Test
    void chaveCurtaEhRecusadaNaInicializacao() {
        assertThatThrownBy(() -> new TokenService("curta", Duration.ofHours(1), agora)).isInstanceOf(IllegalStateException.class);
    }
}
