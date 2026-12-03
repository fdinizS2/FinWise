package com.finwise.finwise_api;

import com.finwise.finwise_api.dominio.MotorSimulacao;
import com.finwise.finwise_api.dominio.TipoInvestimento;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Os valores esperados foram conferidos com o motor antigo do front-end (investimentos.js), centavo por centavo. */
class MotorSimulacaoTest {

    private final MotorSimulacao motor = new MotorSimulacao();

    private MotorSimulacao.Resultado simular(String tipo, String inicial, String mensal, int prazo) {
        return motor.simular(tipo, new MotorSimulacao.Entrada(new BigDecimal(inicial), new BigDecimal(mensal), prazo, null, null));
    }

    @Test
    void cdbComIrRegressivoPorAporte() {
        MotorSimulacao.Resultado r = simular("cdb", "15000", "2000", 12);
        assertThat(r.investido()).isEqualByComparingTo("39000.00");
        assertThat(r.liquido()).isEqualByComparingTo("41800.00");
        assertThat(r.ir()).isEqualByComparingTo("714.32");
        assertThat(r.rentLiquidaAA()).isEqualByComparingTo("10.8547");
        assertThat(r.serie()).hasSize(13);
    }

    @Test
    void tesouroSelicComCustodiaIsentaAte10Mil() {
        MotorSimulacao.Resultado r = simular("tesouro_selic", "50000", "0", 36);
        assertThat(r.liquido()).isEqualByComparingTo("69739.51");
        assertThat(r.custodia()).isEqualByComparingTo("307.53");
        assertThat(r.ir()).isEqualByComparingTo("3483.44");
    }

    @Test
    void poupancaELciSaoIsentas() {
        assertThat(simular("poupanca", "1000", "100", 24).liquido()).isEqualByComparingTo("3670.36");
        MotorSimulacao.Resultado lci = simular("lci_lca", "0", "500", 60);
        assertThat(lci.liquido()).isEqualByComparingTo("40446.79");
        assertThat(lci.ir()).isEqualByComparingTo("0");
    }

    @Test
    void rendaVariavel() {
        assertThat(simular("fii", "20000", "1000", 48).liquido()).isEqualByComparingTo("89216.57");
        // vendas até R$ 20 mil no mês: ações isentas de IR
        assertThat(simular("acoes", "10000", "0", 12).ir()).isEqualByComparingTo("0");
    }

    @Test
    void comparativoTemTodosOsTiposDoMaiorParaOMenor() {
        List<MotorSimulacao.Resultado> lista = motor.compararTodos(
                new MotorSimulacao.Entrada(new BigDecimal("1000"), new BigDecimal("100"), 24, null, null));
        assertThat(lista).hasSize(TipoInvestimento.values().length);
        for (int i = 1; i < lista.size(); i++) {
            assertThat(lista.get(i - 1).liquido()).isGreaterThanOrEqualTo(lista.get(i).liquido());
        }
    }

    @Test
    void parametroInformadoSubstituiOPadrao() {
        MotorSimulacao.Resultado r = motor.simular("cdb", new MotorSimulacao.Entrada(
                new BigDecimal("1000"), BigDecimal.ZERO, 12, Map.of("pctCdi", new BigDecimal("120")), null));
        assertThat(r.params().get("pctCdi")).isEqualByComparingTo("120");
        assertThat(r.liquido()).isGreaterThan(simular("cdb", "1000", "0", 12).liquido());
    }

    @Test
    void rejeitaEntradaInvalida() {
        assertThatThrownBy(() -> simular("cdb", "0", "0", 12))
                .isInstanceOf(DadosInvalidosException.class)
                .hasMessageContaining("aporte inicial ou o aporte mensal");
        assertThatThrownBy(() -> simular("cdb", "100", "0", 601)).isInstanceOf(DadosInvalidosException.class);
        assertThatThrownBy(() -> simular("bitcoin", "100", "0", 12)).isInstanceOf(DadosInvalidosException.class);
    }
}
