package com.finwise.finwise_api.dominio;

import java.math.BigDecimal;

/**
 * Taxas de mercado usadas no simulador, em % ao ano.
 * O usuário pode editar na tela; estes são os valores de referência.
 */
public record PremissasMercado(BigDecimal selic, BigDecimal cdi, BigDecimal ipca, BigDecimal tr, String referencia) {

    /** Referência: Copom de 04/11/2026 e IPCA de out/2026 (12 meses). Mesmos valores do front-end. */
    public static final PremissasMercado PADRAO = new PremissasMercado(
            new BigDecimal("13.75"), new BigDecimal("13.65"), new BigDecimal("4.63"), BigDecimal.ZERO, "nov/2026");

    /** Usa os valores informados e completa os que faltarem com o padrão. */
    public PremissasMercado completarCom(PremissasMercado base) {
        return new PremissasMercado(
                selic != null ? selic : base.selic,
                cdi != null ? cdi : base.cdi,
                ipca != null ? ipca : base.ipca,
                tr != null ? tr : base.tr,
                referencia != null ? referencia : base.referencia);
    }
}
