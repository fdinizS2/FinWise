package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dto.UsuarioDto;
import com.finwise.finwise_api.entity.Usuario;
import com.finwise.finwise_api.exception.AutenticacaoException;
import com.finwise.finwise_api.exception.ConflitoException;
import com.finwise.finwise_api.repository.UsuarioRepository;
import com.finwise.finwise_api.security.TokenService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Cadastro, login e perfil do usuário. */
@Service
public class UsuarioService {

    private final UsuarioRepository usuarios;
    private final PasswordEncoder senhas;
    private final TokenService tokens;
    /** Hash usado quando o e-mail não existe, para o login levar o mesmo tempo nos dois casos. */
    private final String hashFalso;

    public UsuarioService(UsuarioRepository usuarios, PasswordEncoder senhas, TokenService tokens) {
        this.usuarios = usuarios;
        this.senhas = senhas;
        this.tokens = tokens;
        this.hashFalso = senhas.encode("senha-que-nao-existe");
    }

    @Transactional
    public UsuarioDto.AuthResposta cadastrar(UsuarioDto.CadastroRequest req) {
        String email = Textos.email(req.email());
        String telefone = Textos.telefone(req.telefone());
        if (usuarios.existsByEmail(email)) throw new ConflitoException("Este e-mail já está cadastrado.");
        if (telefone != null && usuarios.existsByTelefone(telefone)) throw new ConflitoException("Este telefone já está cadastrado.");

        Usuario u = new Usuario();
        u.setNome(req.nome().trim());
        u.setEmail(email);
        u.setSenhaHash(senhas.encode(req.senha()));
        u.setTelefone(telefone);
        u.setSalario(req.salario());
        u = usuarios.save(u);
        return autenticado(u);
    }

    @Transactional(readOnly = true)
    public UsuarioDto.AuthResposta entrar(UsuarioDto.LoginRequest req) {
        Usuario u = usuarios.findByEmail(Textos.email(req.email())).orElse(null);
        // compara mesmo quando o e-mail não existe: a resposta demora o mesmo e não revela quais e-mails têm conta
        boolean ok = senhas.matches(req.senha(), u != null ? u.getSenhaHash() : hashFalso);
        if (u == null || !ok) throw new AutenticacaoException("E-mail ou senha incorretos.");
        return autenticado(u);
    }

    @Transactional(readOnly = true)
    public UsuarioDto.Resposta buscar(Long usuarioId) {
        return UsuarioDto.Resposta.de(exigir(usuarioId));
    }

    @Transactional
    public UsuarioDto.Resposta atualizarPerfil(Long usuarioId, UsuarioDto.PerfilRequest req) {
        Usuario u = exigir(usuarioId);
        String telefone = Textos.telefone(req.telefone());
        if (telefone != null && usuarios.existsByTelefoneAndIdNot(telefone, usuarioId)) {
            throw new ConflitoException("Este telefone já está em outra conta.");
        }
        u.setNome(req.nome().trim());
        u.setTelefone(telefone);
        u.setSalario(req.salario());
        return UsuarioDto.Resposta.de(u);
    }

    @Transactional
    public UsuarioDto.Resposta atualizarPreferencias(Long usuarioId, UsuarioDto.PreferenciasRequest req) {
        Usuario u = exigir(usuarioId);
        if (req.perfilInvestidor() != null) u.setPerfilInvestidor(req.perfilInvestidor());
        if (req.onboarded() != null) u.setOnboarded(req.onboarded());
        return UsuarioDto.Resposta.de(u);
    }

    /** Usuário do token. Se a conta não existe mais, o token deixa de valer (401). */
    Usuario exigir(Long usuarioId) {
        return usuarios.findById(usuarioId)
                .orElseThrow(() -> new AutenticacaoException("Sua sessão expirou. Entre novamente."));
    }

    private UsuarioDto.AuthResposta autenticado(Usuario u) {
        return new UsuarioDto.AuthResposta(tokens.gerar(u.getId()), tokens.validadeEmSegundos(), UsuarioDto.Resposta.de(u));
    }
}
