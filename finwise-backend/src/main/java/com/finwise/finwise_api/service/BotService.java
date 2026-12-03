package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dto.BotDto;
import com.finwise.finwise_api.dto.CategoriaDto;
import com.finwise.finwise_api.dto.TransacaoDto;
import com.finwise.finwise_api.entity.*;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import com.finwise.finwise_api.exception.NaoEncontradoException;
import com.finwise.finwise_api.repository.InteracaoWhatsAppRepository;
import com.finwise.finwise_api.repository.TransacaoRepository;
import com.finwise.finwise_api.repository.UsuarioRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;

/**
 * Lançamentos vindos do bot do WhatsApp.
 * O bot interpreta a mensagem e envia tipo, valor e categoria; aqui ficam as regras:
 *  - RN006/RI007: só registra se o telefone pertencer a um usuário cadastrado;
 *  - RN007: categoria desconhecida não é registrada (a resposta lista as opções para o bot perguntar);
 *  - RI003: a mesma mensagem (mesmo mensagemId) nunca gera dois lançamentos.
 */
@Service
public class BotService {

    private final UsuarioRepository usuarios;
    private final InteracaoWhatsAppRepository interacoes;
    private final TransacaoRepository transacoes;
    private final CategoriaService categorias;
    private final ConsolidadoService consolidado;

    public BotService(UsuarioRepository usuarios, InteracaoWhatsAppRepository interacoes, TransacaoRepository transacoes,
                      CategoriaService categorias, ConsolidadoService consolidado) {
        this.usuarios = usuarios;
        this.interacoes = interacoes;
        this.transacoes = transacoes;
        this.categorias = categorias;
        this.consolidado = consolidado;
    }

    /** Número desconhecido: a mensagem fica registrada (rastreabilidade), mas nada é lançado. */
    @Transactional(noRollbackFor = NaoEncontradoException.class)
    public BotDto.LancamentoResposta lancar(BotDto.LancamentoRequest req) {
        Optional<InteracaoWhatsApp> repetida = interacoes.findByMensagemId(req.mensagemId());
        if (repetida.isPresent()) { // RI003
            TransacaoDto.Resposta existente = transacoes.findFirstByInteracaoWhatsappId(repetida.get().getId())
                    .map(TransacaoDto.Resposta::de).orElse(null);
            return new BotDto.LancamentoResposta(repetida.get().getId(), existente, true);
        }

        String telefone = exigirTelefone(req.telefone());
        Usuario usuario = usuarios.findByTelefone(telefone).orElse(null);
        InteracaoWhatsApp interacao = new InteracaoWhatsApp();
        interacao.setUsuario(usuario);
        interacao.setNumeroOrigem(telefone);
        interacao.setMensagem(req.mensagem());
        interacao.setMensagemId(req.mensagemId());
        interacao.setProcessada(false);
        if (usuario == null) { // RN006 / RI007
            interacoes.save(interacao);
            throw new NaoEncontradoException("Número não identificado. Cadastre este WhatsApp no seu perfil do FinWise para registrar lançamentos.");
        }

        CategoriaTransacao categoria = categorias.buscarPorNome(usuario.getId(), req.tipo(), req.categoria())
                .orElseThrow(() -> new DadosInvalidosException(List.of(
                        "Categoria \"" + req.categoria() + "\" não encontrada para " + (req.tipo() == TipoTransacao.GASTO ? "despesas" : "receitas") + ".",
                        "Opções: " + String.join(", ", categorias.visiveis(usuario.getId()).stream()
                                .filter(c -> c.getTipo() == req.tipo()).map(CategoriaTransacao::getDescricao).toList()))));

        interacao.setProcessada(true);
        interacao = interacoes.save(interacao);

        LocalDate data = req.data() != null ? req.data() : LocalDate.now();
        Transacao t = new Transacao();
        t.setUsuario(usuario);
        t.setCategoria(categoria);
        t.setTipo(req.tipo());
        t.setValor(req.valor());
        t.setData(data);
        String descricao = Textos.opcional(req.descricao()) != null ? req.descricao().trim() : req.mensagem().trim();
        t.setDescricao(descricao.length() > 255 ? descricao.substring(0, 255) : descricao);
        t.setInteracaoWhatsappId(interacao.getId());
        if (req.tipo() == TipoTransacao.ENTRADA) {
            t.setRecebido(true);
        } else {
            t.setPago(true);
            t.setDataVencimento(data);
        }
        t = transacoes.save(t);
        consolidado.recalcularMes(usuario.getId(), data);
        return new BotDto.LancamentoResposta(interacao.getId(), TransacaoDto.Resposta.de(t), false);
    }

    /** Saldo do mês, últimos lançamentos e categorias do usuário dono do telefone. */
    @Transactional(readOnly = true)
    public BotDto.ResumoResposta resumo(String telefone) {
        Usuario u = usuarios.findByTelefone(exigirTelefone(telefone))
                .orElseThrow(() -> new NaoEncontradoException("Número não identificado."));
        List<TransacaoDto.Resposta> ultimas = transacoes.findByUsuarioIdOrderByDataDescIdDesc(u.getId()).stream()
                .limit(5).map(TransacaoDto.Resposta::de).toList();
        List<CategoriaDto.Resposta> cats = categorias.visiveis(u.getId()).stream().map(CategoriaDto.Resposta::de).toList();
        return new BotDto.ResumoResposta(u.getNome(), consolidado.totaisDoMes(u.getId(), YearMonth.now()), ultimas, cats);
    }

    /** Telefone obrigatório: sem ele, nunca procurar usuário (evita casar com contas sem telefone). */
    private static String exigirTelefone(String telefone) {
        String t = Textos.telefone(telefone);
        if (t == null) throw new DadosInvalidosException("Informe o telefone de origem com código do país e DDD.");
        return t;
    }
}
