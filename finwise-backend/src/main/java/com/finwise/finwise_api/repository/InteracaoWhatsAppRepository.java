package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.InteracaoWhatsApp;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface InteracaoWhatsAppRepository extends JpaRepository<InteracaoWhatsApp, Long> {
    Optional<InteracaoWhatsApp> findByMensagemId(String mensagemId);
}
