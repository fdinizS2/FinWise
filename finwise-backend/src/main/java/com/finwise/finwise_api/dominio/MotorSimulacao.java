package com.finwise.finwise_api.dominio;

import com.finwise.finwise_api.exception.DadosInvalidosException;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Motor de simulação de investimentos (porte do antigo investimentos.js do front-end).
 *
 * Convenções:
 *  - prazo em meses; aporte inicial no mês 0 e aportes mensais no FIM de cada mês; resgate total no fim do prazo;
 *  - mês comercial de 30 dias para a idade de cada aporte (tabela regressiva do IR);
 *  - taxas informadas em % a.a., convertidas para a taxa mensal equivalente (1+a)^(1/12) - 1.
 *
 * Valores em dinheiro são acumulados em BigDecimal (MathContext.DECIMAL128) e arredondados para centavos
 * só no resultado. As taxas mensais usam raiz 12ª, que BigDecimal não calcula: elas vêm de double e são
 * convertidas para BigDecimal antes de entrar nas contas de dinheiro.
 *
 * Classe pura (sem Spring), para poder ser testada isoladamente.
 */
public final class MotorSimulacao {

    private static final MathContext MC = MathContext.DECIMAL128;
    private static final BigDecimal CEM = BigDecimal.valueOf(100);
    private static final double CUSTODIA_B3_AA = 0.20;                                // % a.a. no Tesouro Direto
    private static final BigDecimal ISENCAO_CUSTODIA_SELIC = new BigDecimal("10000"); // Tesouro Selic: até R$ 10 mil sem custódia
    private static final int PRAZO_MAXIMO = 600;

    /** Dados de entrada. params e mercado podem vir incompletos: o que faltar usa o padrão. */
    public record Entrada(BigDecimal aporteInicial, BigDecimal aporteMensal, Integer prazo,
                          Map<String, BigDecimal> params, PremissasMercado mercado) {}

    /** Um ponto do gráfico de evolução. */
    public record Ponto(int mes, BigDecimal investido, BigDecimal bruto) {}

    /** Resultado completo, no mesmo formato que o front-end exibe. */
    public record Resultado(
            String tipo, int prazo,
            BigDecimal investido, BigDecimal bruto, BigDecimal ir, BigDecimal custodia, BigDecimal liquido,
            BigDecimal rendimentoBruto, BigDecimal rendimentoLiquido,
            BigDecimal aliquotaMediaIR,      // fração (0,15 = 15% do lucro)
            BigDecimal rentLiquidaAA,        // % a.a.; nulo se não for possível calcular
            BigDecimal rentRealAA,           // % a.a. acima do IPCA; nulo se não for possível calcular
            BigDecimal liquidoPoderDeCompra, // valor líquido trazido para o poder de compra de hoje
            BigDecimal taxaMensal,           // taxa bruta mensal (renda fixa); nula na renda variável
            List<Ponto> serie,
            Map<String, BigDecimal> params,
            PremissasMercado mercado) {}

    /** Tabela regressiva do IR sobre a renda fixa, pela idade do aporte em dias. */
    public static BigDecimal aliquotaIR(int dias) {
        if (dias <= 180) return new BigDecimal("0.225");
        if (dias <= 360) return new BigDecimal("0.20");
        if (dias <= 720) return new BigDecimal("0.175");
        return new BigDecimal("0.15");
    }

    /** Valida a entrada e devolve as mensagens de erro (lista vazia = tudo certo). */
    public List<String> validar(String tipoId, Entrada e) {
        List<String> erros = new ArrayList<>();
        TipoInvestimento t = TipoInvestimento.porId(tipoId).orElse(null);
        if (t == null) return List.of("Escolha um tipo de investimento.");
        BigDecimal ini = nz(e.aporteInicial()), mes = nz(e.aporteMensal());
        if (ini.signum() < 0 || mes.signum() < 0) erros.add("Os aportes não podem ser negativos.");
        if (ini.signum() <= 0 && mes.signum() <= 0) erros.add("Informe o aporte inicial ou o aporte mensal.");
        if (e.prazo() == null || e.prazo() < 1 || e.prazo() > PRAZO_MAXIMO) erros.add("O prazo deve ser de 1 a 600 meses.");
        Map<String, BigDecimal> p = e.params() == null ? Map.of() : e.params();
        for (TipoInvestimento.Campo c : t.campos()) {
            BigDecimal v = p.get(c.chave());
            if (v != null && v.compareTo(c.minimo()) < 0) erros.add("Informe um valor válido para \"" + c.rotulo() + "\".");
        }
        PremissasMercado m = e.mercado();
        if (m != null) {
            if (negativo(m.selic()) || negativo(m.cdi()) || negativo(m.tr())) erros.add("As premissas de mercado não podem ser negativas.");
            if (m.ipca() != null && m.ipca().compareTo(new BigDecimal("-50")) < 0) erros.add("Premissa \"IPCA\" inválida.");
        }
        return erros;
    }

    /** Simula um tipo de investimento. Lança DadosInvalidosException se a entrada for inválida. */
    public Resultado simular(String tipoId, Entrada e) {
        List<String> erros = validar(tipoId, e);
        if (!erros.isEmpty()) throw new DadosInvalidosException(erros);
        TipoInvestimento t = TipoInvestimento.porId(tipoId).orElseThrow();

        int n = e.prazo();
        BigDecimal aporteInicial = nz(e.aporteInicial());
        BigDecimal aporteMensal = nz(e.aporteMensal());
        Map<String, BigDecimal> p = t.padroes();
        if (e.params() != null) t.campos().forEach(c -> { if (e.params().get(c.chave()) != null) p.put(c.chave(), e.params().get(c.chave())); });
        PremissasMercado m = (e.mercado() == null ? PremissasMercado.PADRAO : e.mercado().completarCom(PremissasMercado.PADRAO));

        BigDecimal saldo = aporteInicial, custo = aporteInicial, custodia = BigDecimal.ZERO, investido = aporteInicial;
        boolean fixa = t.classe() == TipoInvestimento.Classe.FIXA;
        BigDecimal r = fixa ? bd(taxaMensal(t, p, m)) : BigDecimal.ZERO;
        BigDecimal g = bd(aAm(d(p.get("valorizacao")))), y = bd(aAm(d(p.get("dy"))));
        BigDecimal custMes = bd(1 - Math.pow(1 - CUSTODIA_B3_AA / 100, 1.0 / 12));

        List<Ponto> serie = new ArrayList<>();
        serie.add(new Ponto(0, centavos(investido), centavos(saldo)));
        for (int mes = 1; mes <= n; mes++) {
            if (fixa) {
                saldo = saldo.multiply(BigDecimal.ONE.add(r), MC);
                if (t.temCustodia()) {
                    BigDecimal base = t.custodiaIsentaAte10Mil() ? saldo.subtract(ISENCAO_CUSTODIA_SELIC).max(BigDecimal.ZERO) : saldo;
                    BigDecimal taxa = base.multiply(custMes, MC);
                    saldo = saldo.subtract(taxa);
                    custodia = custodia.add(taxa);
                }
            } else {
                // dividendos sobre o saldo do início do mês, reinvestidos
                BigDecimal dividendos = saldo.multiply(y, MC);
                saldo = saldo.multiply(BigDecimal.ONE.add(g), MC).add(dividendos);
                custo = custo.add(dividendos);
            }
            saldo = saldo.add(aporteMensal);
            custo = custo.add(aporteMensal);
            investido = investido.add(aporteMensal);
            serie.add(new Ponto(mes, centavos(investido), centavos(saldo)));
        }

        BigDecimal bruto = saldo;
        BigDecimal ir = BigDecimal.ZERO;
        if (t.imposto() == TipoInvestimento.Imposto.REGRESSIVO) {
            // cada aporte é um "lote" com a própria idade; o fator s distribui a custódia entre os lotes
            List<BigDecimal> aportes = new ArrayList<>();
            List<Integer> idades = new ArrayList<>();
            if (aporteInicial.signum() > 0) { aportes.add(aporteInicial); idades.add(n); }
            if (aporteMensal.signum() > 0) for (int k = 1; k <= n; k++) { aportes.add(aporteMensal); idades.add(n - k); }
            List<BigDecimal> teorico = new ArrayList<>();
            BigDecimal soma = BigDecimal.ZERO;
            for (int i = 0; i < aportes.size(); i++) {
                BigDecimal v = aportes.get(i).multiply(BigDecimal.ONE.add(r).pow(idades.get(i), MC), MC);
                teorico.add(v);
                soma = soma.add(v);
            }
            BigDecimal s = soma.signum() == 0 ? BigDecimal.ONE : saldo.divide(soma, MC);
            for (int i = 0; i < aportes.size(); i++) {
                BigDecimal lucro = teorico.get(i).multiply(s, MC).subtract(aportes.get(i)).max(BigDecimal.ZERO);
                ir = ir.add(aliquotaIR(idades.get(i) * 30).multiply(lucro, MC));
            }
        } else if (t.imposto() == TipoInvestimento.Imposto.GANHO_DE_CAPITAL) {
            BigDecimal lucro = saldo.subtract(custo).max(BigDecimal.ZERO);
            boolean isento = t.isencaoVendaMensal() != null && bruto.compareTo(t.isencaoVendaMensal()) <= 0;
            ir = isento ? BigDecimal.ZERO : lucro.multiply(t.aliquotaGanho(), MC);
        }

        BigDecimal liquido = bruto.subtract(ir);
        BigDecimal rendimentoBruto = bruto.subtract(investido);
        Double tirMensal = tirMensal(aporteInicial.doubleValue(), aporteMensal.doubleValue(), n, liquido.doubleValue());
        Double rentLiquidaAA = tirMensal == null ? null : (Math.pow(1 + tirMensal, 12) - 1) * 100;
        Double rentRealAA = rentLiquidaAA == null ? null : ((1 + rentLiquidaAA / 100) / (1 + d(m.ipca()) / 100) - 1) * 100;
        BigDecimal deflator = bd(Math.pow(1 + d(m.ipca()) / 100, n / 12.0));

        Map<String, BigDecimal> paramsUsados = new LinkedHashMap<>(p);
        return new Resultado(
                t.id(), n,
                centavos(investido), centavos(bruto), centavos(ir), centavos(custodia), centavos(liquido),
                centavos(rendimentoBruto), centavos(liquido.subtract(investido)),
                rendimentoBruto.signum() > 0 ? ir.divide(rendimentoBruto, MC).setScale(4, RoundingMode.HALF_EVEN) : BigDecimal.ZERO,
                pct(rentLiquidaAA), pct(rentRealAA),
                centavos(liquido.divide(deflator, MC)),
                fixa ? r.setScale(8, RoundingMode.HALF_EVEN) : null,
                serie, paramsUsados, m);
    }

    /**
     * Roda todos os tipos com os parâmetros-padrão de cada um e as mesmas premissas de mercado,
     * do maior para o menor valor líquido.
     */
    public List<Resultado> compararTodos(Entrada e) {
        List<Resultado> lista = new ArrayList<>();
        for (TipoInvestimento t : TipoInvestimento.values()) {
            lista.add(simular(t.id(), new Entrada(e.aporteInicial(), e.aporteMensal(), e.prazo(), null, e.mercado())));
        }
        lista.sort(Comparator.comparing(Resultado::liquido).reversed());
        return lista;
    }

    /* ----------------------------------------------------------------------- */

    /** Taxa bruta mensal de cada tipo de renda fixa. */
    private static double taxaMensal(TipoInvestimento t, Map<String, BigDecimal> p, PremissasMercado m) {
        double selic = d(m.selic()), cdi = d(m.cdi()), ipca = d(m.ipca()), tr = d(m.tr());
        return switch (t) {
            case POUPANCA -> selic > 8.5
                    ? (1 + 0.005) * (1 + aAm(tr)) - 1
                    : (1 + aAm(0.7 * selic)) * (1 + aAm(tr)) - 1;
            case CDB, LCI_LCA -> aAm(cdi * d(p.get("pctCdi")) / 100);
            case TESOURO_SELIC -> aAm(selic);
            case TESOURO_PREFIXADO -> aAm(d(p.get("taxa")));
            case TESOURO_IPCA -> aAm(((1 + ipca / 100) * (1 + d(p.get("taxaReal")) / 100) - 1) * 100);
            default -> 0;
        };
    }

    /** Taxa interna de retorno mensal por bisseção (saídas nos aportes, entrada no resgate). */
    static Double tirMensal(double inicial, double aporte, int n, double liquido) {
        double lo = -0.9, hi = 1;
        if (vpl(lo, inicial, aporte, n, liquido) * vpl(hi, inicial, aporte, n, liquido) > 0) return null;
        for (int i = 0; i < 100; i++) {
            double mid = (lo + hi) / 2;
            if (vpl(lo, inicial, aporte, n, liquido) * vpl(mid, inicial, aporte, n, liquido) <= 0) hi = mid; else lo = mid;
        }
        return (lo + hi) / 2;
    }

    private static double vpl(double taxa, double inicial, double aporte, int n, double liquido) {
        double s = 0;
        for (int t = 0; t <= n; t++) {
            double fluxo = (t == 0 ? -inicial : -aporte) + (t == n ? liquido : 0);
            s += fluxo / Math.pow(1 + taxa, t);
        }
        return s;
    }

    /** Converte % ao ano em taxa mensal equivalente (fração). */
    private static double aAm(double aa) {
        return Math.pow(1 + aa / 100, 1.0 / 12) - 1;
    }

    private static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }
    private static boolean negativo(BigDecimal v) { return v != null && v.signum() < 0; }
    private static double d(BigDecimal v) { return v == null ? 0 : v.doubleValue(); }
    private static BigDecimal bd(double v) { return new BigDecimal(v, MC); }
    private static BigDecimal centavos(BigDecimal v) { return v.setScale(2, RoundingMode.HALF_EVEN); }
    private static BigDecimal pct(Double v) {
        return v == null || v.isNaN() || v.isInfinite() ? null : BigDecimal.valueOf(v).setScale(4, RoundingMode.HALF_EVEN);
    }
}
