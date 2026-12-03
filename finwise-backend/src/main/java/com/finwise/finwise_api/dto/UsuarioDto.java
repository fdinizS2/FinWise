package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.entity.Usuario;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** Contratos de cadastro, login e perfil do usuário. */
public final class UsuarioDto {

    private UsuarioDto() {}

    public record CadastroRequest(
            @NotBlank(message = "Informe seu nome.") @Size(min = 2, max = 120, message = "O nome deve ter de 2 a 120 caracteres.") String nome,
            @NotBlank(message = "Informe o e-mail.") @Email(message = "Informe um e-mail válido.") @Size(max = 160) String email,
            @NotBlank(message = "Informe a senha.") @Size(min = 6, max = 72, message = "A senha precisa ter de 6 a 72 caracteres.") String senha,
            @Size(max = 25) String telefone,
            @PositiveOrZero(message = "A renda mensal não pode ser negativa.") @Digits(integer = 10, fraction = 2) BigDecimal salario) {}

    public record LoginRequest(
            @NotBlank(message = "Informe o e-mail.") String email,
            @NotBlank(message = "Informe a senha.") String senha) {}

    public record PerfilRequest(
            @NotBlank(message = "Informe seu nome.") @Size(min = 2, max = 120, message = "O nome deve ter de 2 a 120 caracteres.") String nome,
            @Size(max = 25) String telefone,
            @PositiveOrZero(message = "A renda mensal não pode ser negativa.") @Digits(integer = 10, fraction = 2) BigDecimal salario) {}

    /** Campos opcionais: só os enviados são alterados. */
    public record PreferenciasRequest(
            @Pattern(regexp = "conservador|moderado|agressivo", message = "Perfil de investidor inválido.") String perfilInvestidor,
            Boolean onboarded) {}

    public record Resposta(Long id, String nome, String email, String telefone, BigDecimal salario,
                           String perfilInvestidor, boolean onboarded, OffsetDateTime criadoEm) {
        public static Resposta de(Usuario u) {
            return new Resposta(u.getId(), u.getNome(), u.getEmail(), u.getTelefone(), u.getSalario(),
                    u.getPerfilInvestidor(), u.isOnboarded(), u.getCriadoEm());
        }
    }

    /** Resposta do login e do cadastro: o token vai no cabeçalho Authorization: Bearer <token>. */
    public record AuthResposta(String token, long expiraEmSegundos, Resposta usuario) {}
}
