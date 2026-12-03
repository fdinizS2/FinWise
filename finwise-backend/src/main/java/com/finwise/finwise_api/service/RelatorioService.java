package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dto.RelatorioDto;
import com.finwise.finwise_api.entity.Relatorio;
import com.finwise.finwise_api.entity.RelatorioItem;
import com.finwise.finwise_api.entity.TipoTransacao;
import com.finwise.finwise_api.entity.Transacao;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import com.finwise.finwise_api.exception.NaoEncontradoException;
import com.finwise.finwise_api.repository.RelatorioRepository;
import com.finwise.finwise_api.repository.TransacaoRepository;
import com.finwise.finwise_api.repository.UsuarioRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.List;

/** Relatórios de um período: totais e lista de movimentações, guardados como foto do momento. */
@Service
public class RelatorioService {

    private static final int MAXIMO_MESES = 120;

    private final RelatorioRepository relatorios;
    private final TransacaoRepository transacoes;
    private final UsuarioRepository usuarios;

    public RelatorioService(RelatorioRepository relatorios, TransacaoRepository transacoes, UsuarioRepository usuarios) {
        this.relatorios = relatorios;
        this.transacoes = transacoes;
        this.usuarios = usuarios;
    }

    @Transactional(readOnly = true)
    public List<RelatorioDto.Resposta> listar(Long usuarioId) {
        return relatorios.findByUsuarioIdOrderByCriadoEmDescIdDesc(usuarioId).stream().map(RelatorioDto.Resposta::de).toList();
    }

    @Transactional
    public RelatorioDto.Resposta gerar(Long usuarioId, RelatorioDto.Request req) {
        YearMonth de = ConsolidadoService.mes(req.de());
        YearMonth ate = ConsolidadoService.mes(req.ate());
        if (de.isAfter(ate)) throw new DadosInvalidosException("O mês inicial precisa ser igual ou anterior ao mês final.");
        if (ChronoUnit.MONTHS.between(de, ate) >= MAXIMO_MESES) throw new DadosInvalidosException("O período pode ter no máximo 10 anos.");

        List<Transacao> lista = transacoes.findByUsuarioIdAndDataBetweenOrderByDataAscIdAsc(usuarioId, de.atDay(1), ate.atEndOfMonth());
        ConsolidadoService.Totais t = ConsolidadoService.Totais.de(lista);

        Relatorio r = new Relatorio();
        r.setUsuario(usuarios.getReferenceById(usuarioId));
        r.setMesInicio(de.atDay(1));
        r.setMesFim(ate.atDay(1));
        r.setTotalEntradas(t.entradas());
        r.setTotalGastos(t.gastos());
        r.setSaldoAtual(t.saldoAtual());
        r.setSaldoProjetado(t.saldoProjetado());
        for (Transacao x : lista) {
            RelatorioItem i = new RelatorioItem();
            i.setData(x.getData());
            i.setTipo(x.getTipo());
            i.setCategoria(x.getCategoria().getDescricao());
            i.setDescricao(x.getDescricao() == null ? "" : x.getDescricao());
            i.setValor(x.getValor());
            i.setSituacao(x.getTipo() == TipoTransacao.ENTRADA
                    ? (x.isConcluida() ? "Recebida" : "Prevista")
                    : (x.isConcluida() ? "Paga" : "Pendente"));
            r.adicionarItem(i);
        }
        return RelatorioDto.Resposta.de(relatorios.save(r));
    }

    @Transactional
    public void excluir(Long usuarioId, Long id) {
        relatorios.delete(relatorios.findByIdAndUsuarioId(id, usuarioId)
                .orElseThrow(() -> new NaoEncontradoException("Relatório não encontrado.")));
    }
}
