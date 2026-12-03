package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dominio.RegraOrcamento;
import com.finwise.finwise_api.dto.DashboardDto;
import com.finwise.finwise_api.entity.ConsolidadoFinanceiro;
import com.finwise.finwise_api.entity.TipoTransacao;
import com.finwise.finwise_api.entity.Transacao;
import com.finwise.finwise_api.entity.Usuario;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import com.finwise.finwise_api.repository.ConsolidadoFinanceiroRepository;
import com.finwise.finwise_api.repository.TransacaoRepository;
import com.finwise.finwise_api.repository.UsuarioRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.*;

/** Totais do mês (RN004, RN005), painel e regra 50-30-20. */
@Service
public class ConsolidadoService {

    private final ConsolidadoFinanceiroRepository consolidados;
    private final TransacaoRepository transacoes;
    private final UsuarioRepository usuarios;

    public ConsolidadoService(ConsolidadoFinanceiroRepository consolidados, TransacaoRepository transacoes,
                              UsuarioRepository usuarios) {
        this.consolidados = consolidados;
        this.transacoes = transacoes;
        this.usuarios = usuarios;
    }

    /** Totais de um conjunto de transações. Receitas somam e despesas subtraem (RN004/RN005, RI005). */
    public record Totais(BigDecimal entradas, BigDecimal gastos, BigDecimal saldoAtual, BigDecimal saldoProjetado) {
        public static Totais de(Collection<Transacao> lista) {
            BigDecimal entradas = BigDecimal.ZERO, gastos = BigDecimal.ZERO, atual = BigDecimal.ZERO;
            for (Transacao t : lista) {
                if (t.getTipo() == TipoTransacao.ENTRADA) {
                    entradas = entradas.add(t.getValor());
                    if (t.isConcluida()) atual = atual.add(t.getValor());
                } else {
                    gastos = gastos.add(t.getValor());
                    if (t.isConcluida()) atual = atual.subtract(t.getValor());
                }
            }
            return new Totais(entradas, gastos, atual, entradas.subtract(gastos));
        }
    }

    /** Recalcula e grava o consolidado do mês da data informada. Chamado a cada mudança de transação. */
    @Transactional
    public void recalcularMes(Long usuarioId, LocalDate dataReferencia) {
        YearMonth mes = YearMonth.from(dataReferencia);
        Totais t = Totais.de(transacoes.findByUsuarioIdAndDataBetween(usuarioId, mes.atDay(1), mes.atEndOfMonth()));
        ConsolidadoFinanceiro c = consolidados.findByUsuarioIdAndCompetencia(usuarioId, mes.atDay(1)).orElseGet(() -> {
            ConsolidadoFinanceiro novo = new ConsolidadoFinanceiro();
            novo.setUsuario(usuarios.getReferenceById(usuarioId));
            novo.setCompetencia(mes.atDay(1));
            return novo;
        });
        c.setTotalEntradas(t.entradas());
        c.setTotalGastos(t.gastos());
        c.setSaldoAtual(t.saldoAtual());
        c.setSaldoProjetado(t.saldoProjetado());
        c.setAtualizadoEm(OffsetDateTime.now());
        consolidados.save(c);
    }

    /** Painel de um mês (AAAA-MM): totais, despesas por categoria, últimos 6 meses e regra 50-30-20. */
    @Transactional(readOnly = true)
    public DashboardDto.Resposta painel(Long usuarioId, String mesTexto) {
        YearMonth mes = mes(mesTexto);
        Usuario usuario = usuarios.findById(usuarioId).orElseThrow();
        YearMonth inicio = mes.minusMonths(5);
        List<Transacao> periodo = transacoes.findByUsuarioIdAndDataBetween(usuarioId, inicio.atDay(1), mes.atEndOfMonth());

        Map<YearMonth, List<Transacao>> porMes = new HashMap<>();
        for (Transacao t : periodo) porMes.computeIfAbsent(YearMonth.from(t.getData()), k -> new ArrayList<>()).add(t);

        List<DashboardDto.Totais> seis = new ArrayList<>();
        for (YearMonth m = inicio; !m.isAfter(mes); m = m.plusMonths(1)) { // meses sem movimento entram zerados
            seis.add(totais(m, Totais.de(porMes.getOrDefault(m, List.of()))));
        }

        List<Transacao> doMes = porMes.getOrDefault(mes, List.of());
        Totais t = Totais.de(doMes);
        Map<Long, DashboardDto.DespesaCategoria> porCategoria = new LinkedHashMap<>();
        for (Transacao x : doMes) {
            if (x.getTipo() != TipoTransacao.GASTO) continue;
            porCategoria.merge(x.getCategoria().getId(),
                    new DashboardDto.DespesaCategoria(x.getCategoria().getId(), x.getCategoria().getDescricao(), x.getValor()),
                    (a, b) -> new DashboardDto.DespesaCategoria(a.categoriaId(), a.categoria(), a.total().add(b.total())));
        }
        List<DashboardDto.DespesaCategoria> despesas = porCategoria.values().stream()
                .sorted(Comparator.comparing(DashboardDto.DespesaCategoria::total).reversed()).toList();

        return new DashboardDto.Resposta(mes.toString(), t.entradas(), t.gastos(), t.saldoAtual(), t.saldoProjetado(),
                despesas, seis, RegraOrcamento.calcular(t.entradas(), t.gastos(), usuario.getSalario()));
    }

    /** Totais do mês atual (usado pelo bot do WhatsApp). */
    @Transactional(readOnly = true)
    public DashboardDto.Totais totaisDoMes(Long usuarioId, YearMonth mes) {
        return totais(mes, Totais.de(transacoes.findByUsuarioIdAndDataBetween(usuarioId, mes.atDay(1), mes.atEndOfMonth())));
    }

    static YearMonth mes(String texto) {
        if (texto == null || texto.isBlank()) return YearMonth.now();
        try {
            return YearMonth.parse(texto.trim());
        } catch (DateTimeParseException e) {
            throw new DadosInvalidosException("Mês inválido. Use o formato AAAA-MM, ex.: 2026-12.");
        }
    }

    private static DashboardDto.Totais totais(YearMonth m, Totais t) {
        return new DashboardDto.Totais(m.toString(), t.entradas(), t.gastos(), t.saldoAtual(), t.saldoProjetado());
    }
}
