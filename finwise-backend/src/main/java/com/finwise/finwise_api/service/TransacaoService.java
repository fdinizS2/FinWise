package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dto.TransacaoDto;
import com.finwise.finwise_api.entity.CategoriaTransacao;
import com.finwise.finwise_api.entity.TipoTransacao;
import com.finwise.finwise_api.entity.Transacao;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import com.finwise.finwise_api.exception.NaoEncontradoException;
import com.finwise.finwise_api.repository.TransacaoRepository;
import com.finwise.finwise_api.repository.UsuarioRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Receitas e despesas. Toda operação é filtrada pelo usuário do token (RN001, RN002, RI001, RI006). */
@Service
public class TransacaoService {

    private final TransacaoRepository transacoes;
    private final UsuarioRepository usuarios;
    private final CategoriaService categorias;
    private final ConsolidadoService consolidado;

    public TransacaoService(TransacaoRepository transacoes, UsuarioRepository usuarios,
                            CategoriaService categorias, ConsolidadoService consolidado) {
        this.transacoes = transacoes;
        this.usuarios = usuarios;
        this.categorias = categorias;
        this.consolidado = consolidado;
    }

    /** Lista as transações do usuário. Filtros opcionais: tipo e período (datas inclusivas). */
    @Transactional(readOnly = true)
    public List<TransacaoDto.Resposta> listar(Long usuarioId, TipoTransacao tipo, LocalDate de, LocalDate ate) {
        return transacoes.findByUsuarioIdOrderByDataDescIdDesc(usuarioId).stream()
                .filter(t -> tipo == null || t.getTipo() == tipo)
                .filter(t -> de == null || !t.getData().isBefore(de))
                .filter(t -> ate == null || !t.getData().isAfter(ate))
                .map(TransacaoDto.Resposta::de)
                .toList();
    }

    @Transactional
    public TransacaoDto.Resposta criar(Long usuarioId, TransacaoDto.Request req) {
        Transacao t = new Transacao();
        t.setUsuario(usuarios.getReferenceById(usuarioId));
        aplicar(usuarioId, t, req);
        t = transacoes.save(t);
        consolidado.recalcularMes(usuarioId, t.getData());
        return TransacaoDto.Resposta.de(t);
    }

    @Transactional
    public TransacaoDto.Resposta atualizar(Long usuarioId, Long id, TransacaoDto.Request req) {
        Transacao t = exigir(usuarioId, id);
        LocalDate dataAntiga = t.getData();
        aplicar(usuarioId, t, req);
        transacoes.save(t);
        consolidado.recalcularMes(usuarioId, t.getData());
        if (!sameMonth(dataAntiga, t.getData())) consolidado.recalcularMes(usuarioId, dataAntiga);
        return TransacaoDto.Resposta.de(t);
    }

    /** Marca a despesa como paga (ou a receita como recebida), ou volta para pendente. */
    @Transactional
    public TransacaoDto.Resposta alterarSituacao(Long usuarioId, Long id, boolean concluida) {
        Transacao t = exigir(usuarioId, id);
        if (t.getTipo() == TipoTransacao.ENTRADA) t.setRecebido(concluida); else t.setPago(concluida);
        transacoes.save(t);
        consolidado.recalcularMes(usuarioId, t.getData());
        return TransacaoDto.Resposta.de(t);
    }

    @Transactional
    public void excluir(Long usuarioId, Long id) {
        Transacao t = exigir(usuarioId, id);
        transacoes.delete(t);
        consolidado.recalcularMes(usuarioId, t.getData());
    }

    Transacao exigir(Long usuarioId, Long id) {
        return transacoes.findByIdAndUsuarioId(id, usuarioId)
                .orElseThrow(() -> new NaoEncontradoException("Lançamento não encontrado."));
    }

    /** Valida o pedido (RN003, RI002) e copia os campos para a entidade. */
    private void aplicar(Long usuarioId, Transacao t, TransacaoDto.Request req) {
        List<String> erros = new ArrayList<>();
        CategoriaTransacao categoria = null;
        String nova = Textos.opcional(req.novaCategoria());
        if (nova != null) {
            categoria = categorias.obterOuCriar(usuarioId, req.tipo(), nova);
        } else if (req.categoriaId() == null) {
            erros.add("Escolha uma categoria compatível com o tipo.");
        } else {
            categoria = categorias.buscarVisivel(usuarioId, req.categoriaId());
            if (categoria.getTipo() != req.tipo()) erros.add("Escolha uma categoria compatível com o tipo.");
        }
        if (req.tipo() == TipoTransacao.GASTO && req.dataVencimento() == null) erros.add("Informe a data de vencimento.");
        if (!erros.isEmpty()) throw new DadosInvalidosException(erros);

        t.setTipo(req.tipo());
        t.setCategoria(categoria);
        t.setValor(req.valor());
        t.setData(req.data());
        t.setDescricao(Textos.opcional(req.descricao()));
        if (req.tipo() == TipoTransacao.ENTRADA) {
            t.setRecebido(Boolean.TRUE.equals(req.recebido()));
            t.setPago(null);
            t.setDataVencimento(null);
        } else {
            t.setPago(Boolean.TRUE.equals(req.pago()));
            t.setDataVencimento(req.dataVencimento());
            t.setRecebido(null);
        }
    }

    private static boolean sameMonth(LocalDate a, LocalDate b) {
        return a.getYear() == b.getYear() && a.getMonth() == b.getMonth();
    }
}
