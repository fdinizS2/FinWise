package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.entity.TipoTransacao;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Contratos usados pelo bot do WhatsApp (finwise-bot).
 * O bot interpreta a mensagem (Gemini) e manda para a API os dados já estruturados.
 */
public final class BotDto {

    private BotDto() {}

    public record LancamentoRequest(
            @NotBlank(message = "Informe o telefone de origem.") @Size(max = 25) String telefone,
            @NotBlank(message = "Informe o ID da mensagem.") @Size(max = 120) String mensagemId,
            @NotBlank(message = "Informe a mensagem original.") @Size(max = 4000) String mensagem,
            @NotNull(message = "Informe o tipo.") TipoTransacao tipo,
            @NotNull(message = "Informe o valor.") @Positive(message = "Informe um valor maior que zero.") @Digits(integer = 10, fraction = 2) BigDecimal valor,
            @NotBlank(message = "Informe a categoria.") @Size(max = 80) String categoria,
            @Size(max = 255) String descricao,
            LocalDate data) {}

    /** duplicada = true quando a mesma mensagem já tinha sido registrada (RI003); nada novo foi criado. */
    public record LancamentoResposta(Long interacaoId, TransacaoDto.Resposta transacao, boolean duplicada) {}

    public record ResumoResposta(String nome, DashboardDto.Totais mes, List<TransacaoDto.Resposta> ultimas,
                                 List<CategoriaDto.Resposta> categorias) {}
}
