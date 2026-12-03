package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/** Relatório de um período: guarda a "foto" dos totais e das movimentações no momento em que foi gerado. */
@Entity
@Table(name = "relatorio")
public class Relatorio {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    /** Primeiro dia do mês inicial. */
    @Column(name = "mes_inicio", nullable = false)
    private LocalDate mesInicio;

    /** Primeiro dia do mês final. */
    @Column(name = "mes_fim", nullable = false)
    private LocalDate mesFim;

    @Column(name = "total_entradas", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalEntradas;
    @Column(name = "total_gastos", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalGastos;
    @Column(name = "saldo_atual", nullable = false, precision = 14, scale = 2)
    private BigDecimal saldoAtual;
    @Column(name = "saldo_projetado", nullable = false, precision = 14, scale = 2)
    private BigDecimal saldoProjetado;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @OneToMany(mappedBy = "relatorio", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("data ASC, id ASC")
    private List<RelatorioItem> itens = new ArrayList<>();

    @PrePersist
    void aoCriar() {
        if (criadoEm == null) criadoEm = OffsetDateTime.now();
    }

    public void adicionarItem(RelatorioItem item) {
        item.setRelatorio(this);
        itens.add(item);
    }

    public Long getId() { return id; }
    public Usuario getUsuario() { return usuario; }
    public void setUsuario(Usuario usuario) { this.usuario = usuario; }
    public LocalDate getMesInicio() { return mesInicio; }
    public void setMesInicio(LocalDate mesInicio) { this.mesInicio = mesInicio; }
    public LocalDate getMesFim() { return mesFim; }
    public void setMesFim(LocalDate mesFim) { this.mesFim = mesFim; }
    public BigDecimal getTotalEntradas() { return totalEntradas; }
    public void setTotalEntradas(BigDecimal totalEntradas) { this.totalEntradas = totalEntradas; }
    public BigDecimal getTotalGastos() { return totalGastos; }
    public void setTotalGastos(BigDecimal totalGastos) { this.totalGastos = totalGastos; }
    public BigDecimal getSaldoAtual() { return saldoAtual; }
    public void setSaldoAtual(BigDecimal saldoAtual) { this.saldoAtual = saldoAtual; }
    public BigDecimal getSaldoProjetado() { return saldoProjetado; }
    public void setSaldoProjetado(BigDecimal saldoProjetado) { this.saldoProjetado = saldoProjetado; }
    public OffsetDateTime getCriadoEm() { return criadoEm; }
    public List<RelatorioItem> getItens() { return itens; }
}
