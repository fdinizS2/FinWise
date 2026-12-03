package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.Relatorio;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RelatorioRepository extends JpaRepository<Relatorio, Long> {

    @EntityGraph(attributePaths = "itens")
    List<Relatorio> findByUsuarioIdOrderByCriadoEmDescIdDesc(Long usuarioId);

    Optional<Relatorio> findByIdAndUsuarioId(Long id, Long usuarioId);
}
