package com.finwise.finwise_api.service;

import java.text.Normalizer;
import java.util.Locale;

/** Normalizações de texto usadas em mais de um serviço. */
final class Textos {

    private Textos() {}

    /** E-mail sem espaços nas pontas e em minúsculas. */
    static String email(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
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