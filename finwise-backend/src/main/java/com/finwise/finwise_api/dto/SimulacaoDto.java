package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.dominio.MotorSimulacao;
import com.finwise.finwise_api.dominio.PremissasMercado;
import com.finwise.finwise_api.entity.SimulacaoInvestimento;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class SimulacaoDto {

    private SimulacaoDto() {}

    /** params: parâmetros do tipo (ex.: {"pctCdi": 110}); mercado: premissas (opcional). */
    public record Request(
            @NotBlank(message = "Escolha um tipo de investimento.") String tipo,
            @NotNull(message = "Informe o aporte inicial.") @PositiveOrZero(message = "Os aportes não podem ser negativos.")
            @Digits(integer = 10, fraction = 2, message = "Aporte inicial inválido.") BigDecimal aporteInicial,
            @NotNull(message = "Informe o aporte mensal.") @PositiveOrZero(message = "Os aportes não podem ser negativos.")
            @Digits(integer = 10, fraction = 2, message = "Aporte mensal inválido.") BigDecimal aporteMensal,
            @NotNull(message = "Informe o prazo.") @Min(value = 1, message = "O prazo deve ser de 1 a 600 meses.")
            @Max(value = 600, message = "O prazo deve ser de 1 a 600 meses.") Integer prazo,
            Map<String, BigDecimal> params,
            PremissasMercado mercado) {

        public MotorSimulacao.Entrada paraEntrada() {
            return new MotorSimulacao.Entrada(aporteInicial, aporteMensal, prazo, params, mercado);
        }
    }

    /** Linha do histórico de simulações. */
    public record Resumo(Long id, String tipo, BigDecimal aporteInicial, BigDecimal aporteMensal, Integer prazo,
                         Map<String, BigDecimal> params, PremissasMercado mercado,
                         BigDecimal investido, BigDecimal bruto, BigDecimal ir, BigDecimal liquido,
                         OffsetDateTime criadoEm, OffsetDateTime atualizadoEm) {
        public static Resumo de(SimulacaoInvestimento s) {
            Map<String, BigDecimal> p = new LinkedHashMap<>();
            if (s.getPctCdi() != null) p.put("pctCdi", s.getPctCdi());
            if (s.getTaxaAa() != null) p.put("taxa", s.getTaxaAa());
            if (s.getTaxaReal() != null) p.put("taxaReal", s.getTaxaReal());
            if (s.getDividendYield() != null) p.put("dy", s.getDividendYield());
            if (s.getValorizacao() != null) p.put("valorizacao", s.getValorizacao());
            return new Resumo(s.getId(), s.getTipoInvestimento(), s.getAporteInicial(), s.getAporteMensal(), s.getPrazoMeses(),
                    p, new PremissasMercado(s.getSelic(), s.getCdi(), s.getIpca(), s.getTr(), null),
                    s.getTotalInvestido(), s.getMontanteProjetado(), s.getImpostoRenda(), s.getValorLiquido(),
                    s.getCriadoEm(), s.getAtualizadoEm());
        }
    }

    /** Linha do comparativo entre tipos (sem a série mês a mês, para a resposta ficar leve). */
    public record ItemComparativo(String tipo, BigDecimal liquido, BigDecimal rentLiquidaAA, BigDecimal ir) {
        public static ItemComparativo de(MotorSimulacao.Resultado r) {
            return new ItemComparativo(r.tipo(), r.liquido(), r.rentLiquidaAA(), r.ir());
        }
    }

    /** Resposta de calcular/salvar: a simulação salva, o resultado completo e o comparativo. */
    public record Resposta(Resumo simulacao, MotorSimulacao.Resultado resultado, List<ItemComparativo> comparativo) {}
}
