package com.finwise.finwise_api.security;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Gera e valida os tokens de login (JWT assinado com HMAC-SHA256).
 *
 * O token leva só o ID do usuário ("sub"), a data de emissão ("iat") e a validade ("exp").
 * A assinatura impede que alguém troque o ID: se um byte mudar, a validação falha.
 *
 * Implementado só com a biblioteca padrão do Java (sem dependência externa) e sem Spring,
 * para poder ser testado isoladamente.
 */
public final class TokenService {

    private static final String HEADER_JSON = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64D = Base64.getUrlDecoder();
    private static final Pattern SUB = Pattern.compile("\"sub\":\"(\\d{1,19})\"");
    private static final Pattern EXP = Pattern.compile("\"exp\":(\\d{1,19})");

    private final byte[] chave;
    private final Duration validade;
    private final Clock relogio;

    public TokenService(String segredo, Duration validade, Clock relogio) {
        if (segredo == null || segredo.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("finwise.jwt.secret precisa ter pelo menos 32 caracteres.");
        }
        this.chave = segredo.getBytes(StandardCharsets.UTF_8);
        this.validade = validade;
        this.relogio = relogio;
    }

    /** Validade do token em segundos (o front-end usa para saber quando pedir login de novo). */
    public long validadeEmSegundos() {
        return validade.toSeconds();
    }

    public String gerar(long usuarioId) {
        long agora = relogio.instant().getEpochSecond();
        String payload = "{\"sub\":\"" + usuarioId + "\",\"iat\":" + agora + ",\"exp\":" + (agora + validade.toSeconds()) + "}";
        String corpo = b64(HEADER_JSON) + "." + b64(payload);
        return corpo + "." + B64.encodeToString(assinar(corpo));
    }

    /** Devolve o ID do usuário se o token for autêntico e estiver dentro da validade. */
    public Optional<Long> validar(String token) {
        if (token == null) return Optional.empty();
        String[] partes = token.split("\\.");
        if (partes.length != 3) return Optional.empty();
        try {
            String corpo = partes[0] + "." + partes[1];
            byte[] recebida = B64D.decode(partes[2]);
            // comparação em tempo constante: não revela quantos bytes da assinatura estavam certos
            if (!MessageDigest.isEqual(assinar(corpo), recebida)) return Optional.empty();
            if (!HEADER_JSON.equals(new String(B64D.decode(partes[0]), StandardCharsets.UTF_8))) return Optional.empty();

            String payload = new String(B64D.decode(partes[1]), StandardCharsets.UTF_8);
            Matcher sub = SUB.matcher(payload), exp = EXP.matcher(payload);
            if (!sub.find() || !exp.find()) return Optional.empty();
            if (Long.parseLong(exp.group(1)) <= relogio.instant().getEpochSecond()) return Optional.empty();
            return Optional.of(Long.parseLong(sub.group(1)));
        } catch (IllegalArgumentException e) { // Base64 ou número inválido
            return Optional.empty();
        }
    }

    private byte[] assinar(String corpo) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(chave, "HmacSHA256"));
            return mac.doFinal(corpo.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 indisponível nesta JVM", e);
        }
    }

    private static String b64(String s) {
        return B64.encodeToString(s.getBytes(StandardCharsets.UTF_8));
    }
}
