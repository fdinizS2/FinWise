package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.CategoriaTransacao;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CategoriaTransacaoRepository extends JpaRepository<CategoriaTransacao, Long> {

    /** Categorias padrão do sistema + as criadas pelo usuário (nunca as de outros usuários). */
    @Query("select c from CategoriaTransacao c where c.usuarioId is null or c.usuarioId = :usuarioId order by c.tipo, c.id")
    List<CategoriaTransacao> visiveisPara(@Param("usuarioId") Long usuarioId);
}
