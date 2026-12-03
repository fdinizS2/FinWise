package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.entity.Relatorio;
import com.finwise.finwise_api.entity.RelatorioItem;
import com.finwise.finwise_api.entity.TipoTransacao;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

public final class RelatorioDto {

    private RelatorioDto() {}

    private static final DateTimeFormatter AAAA_MM = DateTimeFormatter.ofPattern("yyyy-MM");

    /** Período em meses, no formato AAAA-MM (ex.: de 2026-10 até 2026-12). */
    public record Request(
            @NotBlank(message = "Informe o mês inicial.") @Pattern(regexp = "\\d{4}-\\d{2}", message = "Mês inicial inválido (use AAAA-MM).") String de,
            @NotBlank(message = "Informe o mês final.") @Pattern(regexp = "\\d{4}-\\d{2}", message = "Mês final inválido (use AAAA-MM).") String ate) {}

    public record Item(LocalDate data, TipoTransacao tipo, String categoria, String descricao, BigDecimal valor, String situacao) {
        static Item de(RelatorioItem i) {
            return new Item(i.getData(), i.getTipo(), i.getCategoria(), i.getDescricao(), i.getValor(), i.getSituacao());
        }
    }

    public record Resposta(Long id, String de, String ate, OffsetDateTime criadoEm,
                           BigDecimal totalEntradas, BigDecimal totalGastos, BigDecimal saldoAtual, BigDecimal saldoProjetado,
                           List<Item> itens) {
        public static Resposta de(Relatorio r) {
            return new Resposta(r.getId(), r.getMesInicio().format(AAAA_MM), r.getMesFim().format(AAAA_MM), r.getCriadoEm(),
                    r.getTotalEntradas(), r.getTotalGastos(), r.getSaldoAtual(), r.getSaldoProjetado(),
                    r.getItens().stream().map(Item::de).toList());
        }
    }
}
