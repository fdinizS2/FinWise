package com.finwise.finwise_api.dto;

import com.finwise.finwise_api.entity.CategoriaTransacao;
import com.finwise.finwise_api.entity.TipoTransacao;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class CategoriaDto {

    private CategoriaDto() {}

    public record Request(
            @NotBlank(message = "Informe o nome da categoria.") @Size(max = 80, message = "O nome da categoria pode ter até 80 caracteres.") String descricao,
            @NotNull(message = "Informe o tipo da categoria.") TipoTransacao tipo) {}

    public record Resposta(Long id, String descricao, TipoTransacao tipo, boolean padrao) {
        public static Resposta de(CategoriaTransacao c) {
            return new Resposta(c.getId(), c.getDescricao(), c.getTipo(), c.isPadrao());
        }
    }
}
