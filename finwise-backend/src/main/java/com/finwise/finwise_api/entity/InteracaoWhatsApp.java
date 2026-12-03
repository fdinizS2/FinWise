package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

import java.time.OffsetDateTime;

/** Mensagem recebida pelo WhatsApp, guardada para rastreabilidade (RN006, RN007, RI003). */
@Entity
@Table(name = "interacao_whatsapp")
public class InteracaoWhatsApp {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Nulo = número que não pertence a nenhum usuário. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    private Usuario usuario;

    @Column(name = "numero_origem", nullable = false, length = 20)
    private String numeroOrigem;

    @Column(nullable = false, length = 4000)
    private String mensagem;

    /** ID da mensagem no WhatsApp/Twilio. Único: o reenvio da mesma mensagem não duplica nada (RI003). */
    @Column(name = "mensagem_id", unique = true, length = 120)
    private String mensagemId;

    @Column(name = "data_hora_recebimento", nullable = false)
    private OffsetDateTime dataHoraRecebimento;

    @Column(nullable = false)
    private boolean processada;

    @PrePersist
    void aoCriar() {
        if (dataHoraRecebimento == null) dataHoraRecebimento = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public Usuario getUsuario() { return usuario; }
    public void setUsuario(Usuario usuario) { this.usuario = usuario; }
    public String getNumeroOrigem() { return numeroOrigem; }
    public void setNumeroOrigem(String numeroOrigem) { this.numeroOrigem = numeroOrigem; }
    public String getMensagem() { return mensagem; }
    public void setMensagem(String mensagem) { this.mensagem = mensagem; }
    public String getMensagemId() { return mensagemId; }
    public void setMensagemId(String mensagemId) { this.mensagemId = mensagemId; }
    public OffsetDateTime getDataHoraRecebimento() { return dataHoraRecebimento; }
    public boolean isProcessada() { return processada; }
    public void setProcessada(boolean processada) { this.processada = processada; }
}
