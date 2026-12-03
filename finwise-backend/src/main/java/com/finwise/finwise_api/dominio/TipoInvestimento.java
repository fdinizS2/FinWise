package com.finwise.finwise_api.dominio;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Tipos de investimento do simulador e as regras de cada um.
 * Os textos de tela (nome, descrição, regras) ficam no front-end; aqui ficam só as regras de cálculo.
 */
public enum TipoInvestimento {

    POUPANCA("poupanca", Classe.FIXA, Imposto.ISENTO, false, false, null, null, List.of()),
    CDB("cdb", Classe.FIXA, Imposto.REGRESSIVO, false, false, null, null,
            List.of(new Campo("pctCdi", "Rentabilidade (% do CDI)", "100", "1"))),
    LCI_LCA("lci_lca", Classe.FIXA, Imposto.ISENTO, false, false, null, null,
            List.of(new Campo("pctCdi", "Rentabilidade (% do CDI)", "90", "1"))),
    TESOURO_SELIC("tesouro_selic", Classe.FIXA, Imposto.REGRESSIVO, true, true, null, null, List.of()),
    TESOURO_PREFIXADO("tesouro_prefixado", Classe.FIXA, Imposto.REGRESSIVO, true, false, null, null,
            List.of(new Campo("taxa", "Taxa do título (% a.a.)", "13.5", "0"))),
    TESOURO_IPCA("tesouro_ipca", Classe.FIXA, Imposto.REGRESSIVO, true, false, null, null,
            List.of(new Campo("taxaReal", "Taxa real (% a.a. acima do IPCA)", "7.5", "0"))),
    FII("fii", Classe.VARIAVEL, Imposto.GANHO_DE_CAPITAL, false, false, new BigDecimal("0.20"), null,
            List.of(new Campo("dy", "Dividend yield (% a.a.)", "9", "0"),
                    new Campo("valorizacao", "Valorização das cotas (% a.a.)", "2", "-50"))),
    ACOES("acoes", Classe.VARIAVEL, Imposto.GANHO_DE_CAPITAL, false, false, new BigDecimal("0.15"), new BigDecimal("20000"),
            List.of(new Campo("dy", "Dividendos (% a.a.)", "4", "0"),
                    new Campo("valorizacao", "Valorização (% a.a.)", "8", "-50")));

    /** Renda fixa (taxa contratada) ou variável (hipótese de valorização e dividendos). */
    public enum Classe { FIXA, VARIAVEL }

    /** Como o imposto de renda incide. */
    public enum Imposto { ISENTO, REGRESSIVO, GANHO_DE_CAPITAL }

    /** Parâmetro que o usuário informa para o tipo, com o valor padrão e o mínimo aceito. */
    public record Campo(String chave, String rotulo, BigDecimal padrao, BigDecimal minimo) {
        Campo(String chave, String rotulo, String padrao, String minimo) {
            this(chave, rotulo, new BigDecimal(padrao), new BigDecimal(minimo));
        }
    }

    private final String id;
    private final Classe classe;
    private final Imposto imposto;
    private final boolean custodia;
    private final boolean custodiaIsentaAte10Mil;
    private final BigDecimal aliquotaGanho;
    private final BigDecimal isencaoVendaMensal;
    private final List<Campo> campos;

    TipoInvestimento(String id, Classe classe, Imposto imposto, boolean custodia, boolean custodiaIsentaAte10Mil,
                     BigDecimal aliquotaGanho, BigDecimal isencaoVendaMensal, List<Campo> campos) {
        this.id = id;
        this.classe = classe;
        this.imposto = imposto;
        this.custodia = custodia;
        this.custodiaIsentaAte10Mil = custodiaIsentaAte10Mil;
        this.aliquotaGanho = aliquotaGanho;
        this.isencaoVendaMensal = isencaoVendaMensal;
        this.campos = campos;
    }

    /** Identificador usado na API e no banco (ex.: "cdb", "tesouro_ipca"). */
    public String id() { return id; }
    public Classe classe() { return classe; }
    public Imposto imposto() { return imposto; }
    public boolean temCustodia() { return custodia; }
    public boolean custodiaIsentaAte10Mil() { return custodiaIsentaAte10Mil; }
    public BigDecimal aliquotaGanho() { return aliquotaGanho; }
    public BigDecimal isencaoVendaMensal() { return isencaoVendaMensal; }
    public List<Campo> campos() { return campos; }

    /** Parâmetros-padrão do tipo, ex.: {pctCdi=100} para o CDB. */
    public Map<String, BigDecimal> padroes() {
        Map<String, BigDecimal> m = new LinkedHashMap<>();
        campos.forEach(c -> m.put(c.chave(), c.padrao()));
        return m;
    }

    public static Optional<TipoInvestimento> porId(String id) {
        return Arrays.stream(values()).filter(t -> t.id.equals(id)).findFirst();
    }
}
