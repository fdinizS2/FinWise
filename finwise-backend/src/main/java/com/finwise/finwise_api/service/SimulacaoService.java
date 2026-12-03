package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dominio.MotorSimulacao;
import com.finwise.finwise_api.dominio.PremissasMercado;
import com.finwise.finwise_api.dto.SimulacaoDto;
import com.finwise.finwise_api.entity.SimulacaoInvestimento;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import com.finwise.finwise_api.exception.NaoEncontradoException;
import com.finwise.finwise_api.repository.SimulacaoInvestimentoRepository;
import com.finwise.finwise_api.repository.UsuarioRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/** Simulador de investimentos: calcula no servidor (MotorSimulacao) e guarda o histórico do usuário. */
@Service
public class SimulacaoService {

    /** Limite das colunas NUMERIC(7,2) de parâmetros e premissas. */
    private static final BigDecimal LIMITE_TAXA = new BigDecimal("10000");

    private final SimulacaoInvestimentoRepository simulacoes;
    private final UsuarioRepository usuarios;
    private final MotorSimulacao motor = new MotorSimulacao();

    public SimulacaoService(SimulacaoInvestimentoRepository simulacoes, UsuarioRepository usuarios) {
        this.simulacoes = simulacoes;
        this.usuarios = usuarios;
    }

    public PremissasMercado premissas() {
        return PremissasMercado.PADRAO;
    }

    @Transactional(readOnly = true)
    public List<SimulacaoDto.Resumo> listar(Long usuarioId) {
        return simulacoes.findByUsuarioIdOrderByAtualizadoEmDescIdDesc(usuarioId).stream().map(SimulacaoDto.Resumo::de).toList();
    }

    /** Calcula e salva uma simulação nova. */
    @Transactional
    public SimulacaoDto.Resposta criar(Long usuarioId, SimulacaoDto.Request req) {
        SimulacaoInvestimento s = new SimulacaoInvestimento();
        s.setUsuario(usuarios.getReferenceById(usuarioId));
        return calcularESalvar(s, req);
    }

    /** Recalcula uma simulação existente com os dados novos e grava por cima (não cria outra). */
    @Transactional
    public SimulacaoDto.Resposta atualizar(Long usuarioId, Long id, SimulacaoDto.Request req) {
        return calcularESalvar(exigir(usuarioId, id), req);
    }

    @Transactional
    public void excluir(Long usuarioId, Long id) {
        simulacoes.delete(exigir(usuarioId, id));
    }

    private SimulacaoInvestimento exigir(Long usuarioId, Long id) {
        return simulacoes.findByIdAndUsuarioId(id, usuarioId)
                .orElseThrow(() -> new NaoEncontradoException("Simulação não encontrada."));
    }

    private SimulacaoDto.Resposta calcularESalvar(SimulacaoInvestimento s, SimulacaoDto.Request req) {
        validarLimites(req);
        MotorSimulacao.Entrada entrada = req.paraEntrada();
        MotorSimulacao.Resultado r = motor.simular(req.tipo(), entrada);
        List<SimulacaoDto.ItemComparativo> comparativo = motor.compararTodos(entrada).stream()
                .map(SimulacaoDto.ItemComparativo::de).toList();

        Map<String, BigDecimal> p = r.params();
        s.setTipoInvestimento(r.tipo());
        s.setAporteInicial(dinheiro(req.aporteInicial()));
        s.setAporteMensal(dinheiro(req.aporteMensal()));
        s.setPrazoMeses(r.prazo());
        s.setTaxaDeJurosMensal(r.taxaMensal());
        s.setPctCdi(taxa(p.get("pctCdi")));
        s.setTaxaAa(taxa(p.get("taxa")));
        s.setTaxaReal(taxa(p.get("taxaReal")));
        s.setDividendYield(taxa(p.get("dy")));
        s.setValorizacao(taxa(p.get("valorizacao")));
        s.setSelic(taxa(r.mercado().selic()));
        s.setCdi(taxa(r.mercado().cdi()));
        s.setIpca(taxa(r.mercado().ipca()));
        s.setTr(taxa(r.mercado().tr()));
        s.setTotalInvestido(r.investido());
        s.setMontanteProjetado(r.bruto());
        s.setImpostoRenda(r.ir());
        s.setValorLiquido(r.liquido());
        s.setAtualizadoEm(OffsetDateTime.now());
        s = simulacoes.save(s);
        return new SimulacaoDto.Resposta(SimulacaoDto.Resumo.de(s), r, comparativo);
    }

    private static void validarLimites(SimulacaoDto.Request req) {
        boolean foraDoLimite = req.params() != null && req.params().values().stream().anyMatch(SimulacaoService::foraDoLimite);
        PremissasMercado m = req.mercado();
        if (m != null) foraDoLimite |= foraDoLimite(m.selic()) || foraDoLimite(m.cdi()) || foraDoLimite(m.ipca()) || foraDoLimite(m.tr());
        if (foraDoLimite) throw new DadosInvalidosException("As taxas informadas estão fora do intervalo aceito.");
    }

    private static boolean foraDoLimite(BigDecimal v) {
        return v != null && v.abs().compareTo(LIMITE_TAXA) >= 0;
    }

    private static BigDecimal dinheiro(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v.setScale(2, RoundingMode.HALF_EVEN);
    }

    private static BigDecimal taxa(BigDecimal v) {
        return v == null ? null : v.setScale(2, RoundingMode.HALF_EVEN);
    }
}
