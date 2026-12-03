package com.finwise.finwise_api.repository;

import com.finwise.finwise_api.entity.Usuario;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UsuarioRepository extends JpaRepository<Usuario, Long> {
    Optional<Usuario> findByEmail(String email);
    boolean existsByEmail(String email);
    Optional<Usuario> findByTelefone(String telefone);
    boolean existsByTelefoneAndIdNot(String telefone, Long id);
    boolean existsByTelefone(String telefone);
}
