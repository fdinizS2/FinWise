package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/** Receita (ENTRADA) ou despesa (GASTO) de um usuário. */
@Entity
@Table(name = "transacao")
public class Transacao {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    private Usuario usuario;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "categoria_id", nullable = false)
    private CategoriaTransacao categoria;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 7)
    private TipoTransacao tipo;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal valor;

    @Column(nullable = false)
    private LocalDate data;

    @Column(length = 255)
    private String descricao;

    /** Só receitas: o dinheiro já entrou? */
    private Boolean recebido;

    /** Só despesas. */
    @Column(name = "data_vencimento")
    private LocalDate dataVencimento;

    /** Só despesas: já foi paga? */
    private Boolean pago;

    /** Nulo quando cadastrada pelo site; preenchido quando veio do WhatsApp. */
    @Column(name = "interacao_whatsapp_id")
    private Long interacaoWhatsappId;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @PrePersist
    void aoCriar() {
        if (criadoEm == null) criadoEm = OffsetDateTime.now();
    }

    /** Para receita: recebida; para despesa: paga. */
    public boolean isConcluida() {
        return tipo == TipoTransacao.ENTRADA ? Boolean.TRUE.equals(recebido) : Boolean.TRUE.equals(pago);
    }

    public Long getId() { return id; }
    public Usuario getUsuario() { return usuario; }
    public void setUsuario(Usuario usuario) { this.usuario = usuario; }
    public CategoriaTransacao getCategoria() { return categoria; }
    public void setCategoria(CategoriaTransacao categoria) { this.categoria = categoria; }
    public TipoTransacao getTipo() { return tipo; }
    public void setTipo(TipoTransacao tipo) { this.tipo = tipo; }
    public BigDecimal getValor() { return valor; }
    public void setValor(BigDecimal valor) { this.valor = valor; }
    public LocalDate getData() { return data; }
    public void setData(LocalDate data) { this.data = data; }
    public String getDescricao() { return descricao; }
    public void setDescricao(String descricao) { this.descricao = descricao; }
    public Boolean getRecebido() { return recebido; }
    public void setRecebido(Boolean recebido) { this.recebido = recebido; }
    public LocalDate getDataVencimento() { return dataVencimento; }
    public void setDataVencimento(LocalDate dataVencimento) { this.dataVencimento = dataVencimento; }
    public Boolean getPago() { return pago; }
    public void setPago(Boolean pago) { this.pago = pago; }
    public Long getInteracaoWhatsappId() { return interacaoWhatsappId; }
    public void setInteracaoWhatsappId(Long interacaoWhatsappId) { this.interacaoWhatsappId = interacaoWhatsappId; }
    public OffsetDateTime getCriadoEm() { return criadoEm; }
}
