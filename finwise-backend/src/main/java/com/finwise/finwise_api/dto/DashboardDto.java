package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.dominio.RegraOrcamento;

import java.math.BigDecimal;
import java.util.List;

public final class DashboardDto {

    private DashboardDto() {}

    public record Totais(String mes, BigDecimal totalEntradas, BigDecimal totalGastos,
                         BigDecimal saldoAtual, BigDecimal saldoProjetado) {}

    public record DespesaCategoria(Long categoriaId, String categoria, BigDecimal total) {}

    /** Tudo o que o painel de um mês precisa. mes no formato AAAA-MM. */
    public record Resposta(String mes, BigDecimal totalEntradas, BigDecimal totalGastos,
                           BigDecimal saldoAtual, BigDecimal saldoProjetado,
                           List<DespesaCategoria> despesasPorCategoria,
                           List<Totais> ultimosSeisMeses,
                           RegraOrcamento.Resultado regra502030) {}
}
