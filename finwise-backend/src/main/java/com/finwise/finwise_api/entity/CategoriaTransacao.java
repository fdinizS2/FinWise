package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "categoria_transacao")
public class CategoriaTransacao {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Nulo = categoria padrão do sistema (visível para todos). Preenchido = categoria criada por um usuário. */
    @Column(name = "usuario_id")
    private Long usuarioId;

    @Column(nullable = false, length = 80)
    private String descricao;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 7)
    private TipoTransacao tipo;

    /** Categoria padrão do sistema (não pode ser excluída por usuários). */
    public boolean isPadrao() {
        return usuarioId == null;
    }

    /** O usuário pode usar esta categoria? (padrão ou dele) */
    public boolean visivelPara(Long idUsuario) {
        return usuarioId == null || usuarioId.equals(idUsuario);
    }

    public Long getId() { return id; }
    public Long getUsuarioId() { return usuarioId; }
    public void setUsuarioId(Long usuarioId) { this.usuarioId = usuarioId; }
    public String getDescricao() { return descricao; }
    public void setDescricao(String descricao) { this.descricao = descricao; }
    public TipoTransacao getTipo() { return tipo; }
    public void setTipo(TipoTransacao tipo) { this.tipo = tipo; }
}
