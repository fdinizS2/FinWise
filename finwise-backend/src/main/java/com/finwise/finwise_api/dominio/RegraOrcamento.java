package com.finwise.finwise_api.dominio;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/**
 * Regra 50-30-20 do FinWise: 50% da renda para custos e necessidades, 30% para investimentos
 * e 20% para a reserva de emergência. O que sobra depois dos custos é dividido entre investimentos
 * e reserva na mesma proporção (30:20).
 *
 * Classe pura (sem Spring), igual à função regra502030 do front-end.
 */
public final class RegraOrcamento {

    public static final BigDecimal CUSTOS = new BigDecimal("0.50");
    public static final BigDecimal INVESTIMENTOS = new BigDecimal("0.30");
    public static final BigDecimal RESERVA = new BigDecimal("0.20");

    private RegraOrcamento() {}

    public record Resultado(
            BigDecimal renda, BigDecimal custos, BigDecimal sobra,
            boolean rendaEstimada,          // true = usou a renda do perfil porque o mês não tem receitas
            BigDecimal limiteCustos, BigDecimal metaInvestimentos, BigDecimal metaReserva,
            BigDecimal paraInvestir, BigDecimal paraReserva,
            BigDecimal pctCustos) {}         // fração da renda gasta em custos (0,62 = 62%)

    /**
     * @param totalEntradas receitas do mês
     * @param totalGastos   despesas do mês
     * @param salario       renda informada no perfil (usada quando o mês não tem receitas); pode ser nula
     */
    public static Resultado calcular(BigDecimal totalEntradas, BigDecimal totalGastos, BigDecimal salario) {
        BigDecimal entradas = nz(totalEntradas), custos = nz(totalGastos);
        boolean usouSalario = entradas.signum() <= 0;
        BigDecimal renda = usouSalario ? nz(salario) : entradas;
        BigDecimal sobra = renda.subtract(custos).max(BigDecimal.ZERO);
        BigDecimal parteInvestir = INVESTIMENTOS.divide(INVESTIMENTOS.add(RESERVA), MathContext.DECIMAL128);
        BigDecimal parteReserva = RESERVA.divide(INVESTIMENTOS.add(RESERVA), MathContext.DECIMAL128);
        return new Resultado(
                c(renda), c(custos), c(sobra),
                usouSalario && renda.signum() > 0,
                c(renda.multiply(CUSTOS)), c(renda.multiply(INVESTIMENTOS)), c(renda.multiply(RESERVA)),
                c(sobra.multiply(parteInvestir)), c(sobra.multiply(parteReserva)),
                renda.signum() > 0 ? custos.divide(renda, 4, RoundingMode.HALF_EVEN) : BigDecimal.ZERO);
    }

    private static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }
    private static BigDecimal c(BigDecimal v) { return v.setScale(2, RoundingMode.HALF_EVEN); }
}
