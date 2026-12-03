package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.SimulacaoInvestimento;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SimulacaoInvestimentoRepository extends JpaRepository<SimulacaoInvestimento, Long> {
    List<SimulacaoInvestimento> findByUsuarioIdOrderByAtualizadoEmDescIdDesc(Long usuarioId);
    Optional<SimulacaoInvestimento> findByIdAndUsuarioId(Long id, Long usuarioId);
}
