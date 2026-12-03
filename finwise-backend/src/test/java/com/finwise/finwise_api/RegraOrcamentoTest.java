package com.finwise.finwise_api;

import com.finwise.finwise_api.dominio.RegraOrcamento;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class RegraOrcamentoTest {

    @Test
    void divideASobraEntreInvestimentosEReservaNaProporcao30Para20() {
        RegraOrcamento.Resultado r = RegraOrcamento.calcular(new BigDecimal("5000"), new BigDecimal("2350"), null);
        assertThat(r.limiteCustos()).isEqualByComparingTo("2500");
        assertThat(r.metaInvestimentos()).isEqualByComparingTo("1500");
        assertThat(r.metaReserva()).isEqualByComparingTo("1000");
        assertThat(r.paraInvestir()).isEqualByComparingTo("1590");
        assertThat(r.paraReserva()).isEqualByComparingTo("1060");
        assertThat(r.pctCustos()).isEqualByComparingTo("0.47");
        assertThat(r.rendaEstimada()).isFalse();
    }

    @Test
    void semReceitasNoMesUsaARendaDoPerfil() {
        RegraOrcamento.Resultado r = RegraOrcamento.calcular(BigDecimal.ZERO, new BigDecimal("800"), new BigDecimal("4000"));
        assertThat(r.renda()).isEqualByComparingTo("4000");
        assertThat(r.rendaEstimada()).isTrue();
    }

    @Test
    void gastosAcimaDaRendaNaoGeramSobraNegativa() {
        RegraOrcamento.Resultado r = RegraOrcamento.calcular(new BigDecimal("1000"), new BigDecimal("1500"), null);
        assertThat(r.sobra()).isEqualByComparingTo("0");
        assertThat(r.paraInvestir()).isEqualByComparingTo("0");
    }
}
