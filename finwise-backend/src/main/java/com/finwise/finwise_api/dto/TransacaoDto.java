package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.entity.TipoTransacao;
import com.finwise.finwise_api.entity.Transacao;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public final class TransacaoDto {

    private TransacaoDto() {}

    /**
     * Criação e edição de receitas e despesas.
     * Informe categoriaId OU novaCategoria (o nome de uma categoria nova, criada na hora).
     */
    public record Request(
            @NotNull(message = "Informe o tipo.") TipoTransacao tipo,
            Long categoriaId,
            @Size(max = 80, message = "O nome da categoria pode ter até 80 caracteres.") String novaCategoria,
            @NotNull(message = "Informe o valor.") @Positive(message = "Informe um valor maior que zero.")
            @Digits(integer = 10, fraction = 2, message = "Valor inválido.") BigDecimal valor,
            @NotNull(message = "Informe a data.") LocalDate data,
            @Size(max = 255, message = "A descrição pode ter até 255 caracteres.") String descricao,
            LocalDate dataVencimento,
            Boolean pago,
            Boolean recebido) {}

    /** Marca como paga/recebida (true) ou pendente/prevista (false). */
    public record SituacaoRequest(@NotNull(message = "Informe a situação.") Boolean concluida) {}

    public record Resposta(Long id, TipoTransacao tipo, Long categoriaId, String categoria, BigDecimal valor,
                           LocalDate data, String descricao, Boolean recebido, LocalDate dataVencimento, Boolean pago,
                           String origem, OffsetDateTime criadoEm) {
        public static Resposta de(Transacao t) {
            return new Resposta(t.getId(), t.getTipo(), t.getCategoria().getId(), t.getCategoria().getDescricao(),
                    t.getValor(), t.getData(), t.getDescricao(), t.getRecebido(), t.getDataVencimento(), t.getPago(),
                    t.getInteracaoWhatsappId() != null ? "WHATSAPP" : "WEB", t.getCriadoEm());
        }
    }
}
