package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.Transacao;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface TransacaoRepository extends JpaRepository<Transacao, Long> {

    List<Transacao> findByUsuarioIdOrderByDataDescIdDesc(Long usuarioId);

    /** Busca por ID garantindo que a transação é do usuário (RI006). */
    Optional<Transacao> findByIdAndUsuarioId(Long id, Long usuarioId);

    List<Transacao> findByUsuarioIdAndDataBetween(Long usuarioId, LocalDate inicio, LocalDate fim);

    List<Transacao> findByUsuarioIdAndDataBetweenOrderByDataAscIdAsc(Long usuarioId, LocalDate inicio, LocalDate fim);

    boolean existsByCategoriaId(Long categoriaId);

    Optional<Transacao> findFirstByInteracaoWhatsappId(Long interacaoWhatsappId);
}
