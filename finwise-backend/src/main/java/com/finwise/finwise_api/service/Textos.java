package com.finwise.finwise_api.service;

import com.finwise.finwise_api.exception.DadosInvalidosException;

import java.text.Normalizer;
import java.util.Locale;

/** Normalizações de texto usadas em mais de um serviço. */
final class Textos {

    private Textos() {}

    /** E-mail sem espaços nas pontas e em minúsculas. */
    static String email(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    /**
     * Telefone só com dígitos (ex.: "+55 (11) 99999-9999" vira "5511999999999").
     * Vazio vira nulo. Com dígitos, exige código do país + DDD (12 a 15 dígitos).
     */
    static String telefone(String telefone) {
        if (telefone == null) return null;
        String digitos = telefone.replaceAll("\\D", "");
        if (digitos.isEmpty()) return null;
        if (digitos.length() < 12 || digitos.length() > 15) {
            throw new DadosInvalidosException("Informe o WhatsApp com código do país e DDD, ex.: 5511999999999.");
        }
        return digitos;
    }

    /** Para comparar nomes de categoria: sem acento, minúsculo e sem espaços extras ("Saúde " = "saude"). */
    static String chave(String s) {
        if (s == null) return "";
        String semAcento = Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return semAcento.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    /** Texto aparado; vazio vira nulo. */
    static String opcional(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
