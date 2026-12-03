package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.ConsolidadoFinanceiro;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface ConsolidadoFinanceiroRepository extends JpaRepository<ConsolidadoFinanceiro, Long> {
    Optional<ConsolidadoFinanceiro> findByUsuarioIdAndCompetencia(Long usuarioId, LocalDate competencia);
}
