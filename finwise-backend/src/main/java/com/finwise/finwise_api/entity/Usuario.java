package com.finwise.finwise_api.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

@Entity
@Table(name = "usuario")
public class Usuario {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String nome;

    /** Sempre em minúsculas, sem espaços nas pontas. */
    @Column(nullable = false, unique = true, length = 160)
    private String email;

    /** Hash BCrypt da senha. A senha em si nunca é gravada. */
    @Column(name = "senha_hash", nullable = false)
    private String senhaHash;

    /** Só dígitos, com código do país e DDD (ex.: 5511999999999). Usado pelo bot do WhatsApp. */
    @Column(unique = true, length = 20)
    private String telefone;

    /** Renda mensal informada no perfil (usada quando o mês não tem receitas). */
    @Column(precision = 12, scale = 2)
    private BigDecimal salario;

    /** conservador, moderado ou agressivo. */
    @Column(name = "perfil_investidor", nullable = false, length = 20)
    private String perfilInvestidor = "moderado";

    /** true depois que o usuário passou pela apresentação inicial. */
    @Column(nullable = false)
    private boolean onboarded;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @PrePersist
    void aoCriar() {
        if (criadoEm == null) criadoEm = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getNome() { return nome; }
    public void setNome(String nome) { this.nome = nome; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getSenhaHash() { return senhaHash; }
    public void setSenhaHash(String senhaHash) { this.senhaHash = senhaHash; }
    public String getTelefone() { return telefone; }
    public void setTelefone(String telefone) { this.telefone = telefone; }
    public BigDecimal getSalario() { return salario; }
    public void setSalario(BigDecimal salario) { this.salario = salario; }
    public String getPerfilInvestidor() { return perfilInvestidor; }
    public void setPerfilInvestidor(String perfilInvestidor) { this.perfilInvestidor = perfilInvestidor; }
    public boolean isOnboarded() { return onboarded; }
    public void setOnboarded(boolean onboarded) { this.onboarded = onboarded; }
    public OffsetDateTime getCriadoEm() { return criadoEm; }
}
