package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Simulação salva no histórico do usuário: os dados informados e o resumo do resultado. */
@Entity
@Table(name = "simulacao_investimento")
public class SimulacaoInvestimento {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    /** Ex.: "cdb", "tesouro_ipca" (ver TipoInvestimento). */
    @Column(name = "tipo_investimento", nullable = false, length = 30)
    private String tipoInvestimento;

    @Column(name = "aporte_inicial", nullable = false, precision = 14, scale = 2)
    private BigDecimal aporteInicial;

    @Column(name = "aporte_mensal", nullable = false, precision = 14, scale = 2)
    private BigDecimal aporteMensal;

    @Column(name = "prazo_meses", nullable = false)
    private Integer prazoMeses;

    /** Taxa bruta mensal equivalente (renda fixa). Nula na renda variável. */
    @Column(name = "taxa_de_juros_mensal", precision = 12, scale = 8)
    private BigDecimal taxaDeJurosMensal;

    // Parâmetros do tipo (cada tipo usa só alguns; os outros ficam nulos)
    @Column(name = "pct_cdi", precision = 7, scale = 2)
    private BigDecimal pctCdi;
    @Column(name = "taxa_aa", precision = 7, scale = 2)
    private BigDecimal taxaAa;
    @Column(name = "taxa_real", precision = 7, scale = 2)
    private BigDecimal taxaReal;
    @Column(name = "dividend_yield", precision = 7, scale = 2)
    private BigDecimal dividendYield;
    @Column(precision = 7, scale = 2)
    private BigDecimal valorizacao;

    // Premissas de mercado usadas (% a.a.)
    @Column(nullable = false, precision = 7, scale = 2)
    private BigDecimal selic;
    @Column(nullable = false, precision = 7, scale = 2)
    private BigDecimal cdi;
    @Column(nullable = false, precision = 7, scale = 2)
    private BigDecimal ipca;
    @Column(nullable = false, precision = 7, scale = 2)
    private BigDecimal tr;

    // Resumo do resultado
    @Column(name = "total_investido", nullable = false, precision = 16, scale = 2)
    private BigDecimal totalInvestido;
    /** Saldo bruto no fim do prazo, antes do IR. */
    @Column(name = "montante_projetado", nullable = false, precision = 16, scale = 2)
    private BigDecimal montanteProjetado;
    @Column(name = "imposto_renda", nullable = false, precision = 16, scale = 2)
    private BigDecimal impostoRenda;
    @Column(name = "valor_liquido", nullable = false, precision = 16, scale = 2)
    private BigDecimal valorLiquido;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @Column(name = "atualizado_em", nullable = false)
    private OffsetDateTime atualizadoEm;

    @PrePersist
    void aoCriar() {
        OffsetDateTime agora = OffsetDateTime.now();
        if (criadoEm == null) criadoEm = agora;
        if (atualizadoEm == null) atualizadoEm = agora;
    }

    public Long getId() { return id; }
    public Usuario getUsuario() { return usuario; }
    public void setUsuario(Usuario usuario) { this.usuario = usuario; }
    public String getTipoInvestimento() { return tipoInvestimento; }
    public void setTipoInvestimento(String tipoInvestimento) { this.tipoInvestimento = tipoInvestimento; }
    public BigDecimal getAporteInicial() { return aporteInicial; }
    public void setAporteInicial(BigDecimal aporteInicial) { this.aporteInicial = aporteInicial; }
    public BigDecimal getAporteMensal() { return aporteMensal; }
    public void setAporteMensal(BigDecimal aporteMensal) { this.aporteMensal = aporteMensal; }
    public Integer getPrazoMeses() { return prazoMeses; }
    public void setPrazoMeses(Integer prazoMeses) { this.prazoMeses = prazoMeses; }
    public BigDecimal getTaxaDeJurosMensal() { return taxaDeJurosMensal; }
    public void setTaxaDeJurosMensal(BigDecimal taxaDeJurosMensal) { this.taxaDeJurosMensal = taxaDeJurosMensal; }
    public BigDecimal getPctCdi() { return pctCdi; }
    public void setPctCdi(BigDecimal pctCdi) { this.pctCdi = pctCdi; }
    public BigDecimal getTaxaAa() { return taxaAa; }
    public void setTaxaAa(BigDecimal taxaAa) { this.taxaAa = taxaAa; }
    public BigDecimal getTaxaReal() { return taxaReal; }
    public void setTaxaReal(BigDecimal taxaReal) { this.taxaReal = taxaReal; }
    public BigDecimal getDividendYield() { return dividendYield; }
    public void setDividendYield(BigDecimal dividendYield) { this.dividendYield = dividendYield; }
    public BigDecimal getValorizacao() { return valorizacao; }
    public void setValorizacao(BigDecimal valorizacao) { this.valorizacao = valorizacao; }
    public BigDecimal getSelic() { return selic; }
    public void setSelic(BigDecimal selic) { this.selic = selic; }
    public BigDecimal getCdi() { return cdi; }
    public void setCdi(BigDecimal cdi) { this.cdi = cdi; }
    public BigDecimal getIpca() { return ipca; }
    public void setIpca(BigDecimal ipca) { this.ipca = ipca; }
    public BigDecimal getTr() { return tr; }
    public void setTr(BigDecimal tr) { this.tr = tr; }
    public BigDecimal getTotalInvestido() { return totalInvestido; }
    public void setTotalInvestido(BigDecimal totalInvestido) { this.totalInvestido = totalInvestido; }
    public BigDecimal getMontanteProjetado() { return montanteProjetado; }
    public void setMontanteProjetado(BigDecimal montanteProjetado) { this.montanteProjetado = montanteProjetado; }
    public BigDecimal getImpostoRenda() { return impostoRenda; }
    public void setImpostoRenda(BigDecimal impostoRenda) { this.impostoRenda = impostoRenda; }
    public BigDecimal getValorLiquido() { return valorLiquido; }
    public void setValorLiquido(BigDecimal valorLiquido) { this.valorLiquido = valorLiquido; }
    public OffsetDateTime getCriadoEm() { return criadoEm; }
    public OffsetDateTime getAtualizadoEm() { return atualizadoEm; }
    public void setAtualizadoEm(OffsetDateTime atualizadoEm) { this.atualizadoEm = atualizadoEm; }
}
