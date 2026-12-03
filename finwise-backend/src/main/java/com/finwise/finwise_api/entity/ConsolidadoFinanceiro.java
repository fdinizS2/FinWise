package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/** Totais de um mês de um usuário (RN004/RN005). Recalculado sempre que uma transação muda. */
@Entity
@Table(name = "consolidado_financeiro")
public class ConsolidadoFinanceiro {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    /** Sempre o dia 1 do mês (ex.: 2026-12-01). */
    @Column(nullable = false)
    private LocalDate competencia;

    @Column(name = "total_entradas", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalEntradas = BigDecimal.ZERO;

    @Column(name = "total_gastos", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalGastos = BigDecimal.ZERO;

    /** O que já entrou menos o que já foi pago. */
    @Column(name = "saldo_atual", nullable = false, precision = 14, scale = 2)
    private BigDecimal saldoAtual = BigDecimal.ZERO;

    /** Todas as receitas menos todas as despesas do mês, pagas ou não. */
    @Column(name = "saldo_projetado", nullable = false, precision = 14, scale = 2)
    private BigDecimal saldoProjetado = BigDecimal.ZERO;

    @Column(name = "atualizado_em", nullable = false)
    private OffsetDateTime atualizadoEm;

    public Long getId() { return id; }
    public Usuario getUsuario() { return usuario; }
    public void setUsuario(Usuario usuario) { this.usuario = usuario; }
    public LocalDate getCompetencia() { return competencia; }
    public void setCompetencia(LocalDate competencia) { this.competencia = competencia; }
    public BigDecimal getTotalEntradas() { return totalEntradas; }
    public void setTotalEntradas(BigDecimal totalEntradas) { this.totalEntradas = totalEntradas; }
    public BigDecimal getTotalGastos() { return totalGastos; }
    public void setTotalGastos(BigDecimal totalGastos) { this.totalGastos = totalGastos; }
    public BigDecimal getSaldoAtual() { return saldoAtual; }
    public void setSaldoAtual(BigDecimal saldoAtual) { this.saldoAtual = saldoAtual; }
    public BigDecimal getSaldoProjetado() { return saldoProjetado; }
    public void setSaldoProjetado(BigDecimal saldoProjetado) { this.saldoProjetado = saldoProjetado; }
    public OffsetDateTime getAtualizadoEm() { return atualizadoEm; }
    public void setAtualizadoEm(OffsetDateTime atualizadoEm) { this.atualizadoEm = atualizadoEm; }
}
