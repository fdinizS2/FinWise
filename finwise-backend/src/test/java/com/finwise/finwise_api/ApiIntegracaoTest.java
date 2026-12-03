package com.finwise.finwise_api;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Sobe a aplicação inteira com o banco H2 em memória (perfil "test"), roda as migrações do Flyway
 * e testa a API pelo HTTP, como o front-end faria.
 */
@SpringBootTest
@ActiveProfiles("test")
class ApiIntegracaoTest {

    @Autowired
    private WebApplicationContext contexto;

    private MockMvc mvc;

    @BeforeEach
    void preparar() {
        mvc = MockMvcBuilders.webAppContextSetup(contexto).apply(springSecurity()).build();
    }

    /* ----------------------------- auxiliares ----------------------------- */

    private record Conta(String token, String email, String telefone) {}

    private Conta cadastrar(String telefone) throws Exception {
        String email = "teste-" + UUID.randomUUID() + "@finwise.dev";
        String corpo = """
                {"nome":"Pessoa Teste","email":"%s","senha":"segredo123","telefone":"%s","salario":4000}
                """.formatted(email, telefone == null ? "" : telefone);
        MvcResult r = mvc.perform(post("/api/auth/cadastro").contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.usuario.email").value(email))
                .andReturn();
        return new Conta(JsonPath.read(r.getResponse().getContentAsString(), "$.token"), email, telefone);
    }

    private String bearer(Conta c) {
        return "Bearer " + c.token();
    }

    private long categoria(Conta c, String nome) throws Exception {
        String json = mvc.perform(get("/api/categorias").header("Authorization", bearer(c)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<Integer> ids = JsonPath.read(json, "$[?(@.descricao == '" + nome + "')].id");
        return ids.get(0).longValue();
    }

    private long criarGasto(Conta c, String valor, boolean pago) throws Exception {
        String hoje = LocalDate.now().toString();
        String corpo = """
                {"tipo":"GASTO","categoriaId":%d,"valor":%s,"data":"%s","dataVencimento":"%s","pago":%s,"descricao":"Mercado"}
                """.formatted(categoria(c, "Alimentação"), valor, hoje, hoje, pago);
        String json = mvc.perform(post("/api/transacoes").header("Authorization", bearer(c))
                        .contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(json, "$.id")).longValue();
    }

    /* ------------------------------- testes ------------------------------- */

    @Test
    void semTokenNaoAcessaNada() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/transacoes")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me").header("Authorization", "Bearer token-falso")).andExpect(status().isUnauthorized());
    }

    @Test
    void cadastroLoginEPerfil() throws Exception {
        Conta c = cadastrar(null);
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + c.email().toUpperCase() + "\",\"senha\":\"segredo123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + c.email() + "\",\"senha\":\"errada\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/cadastro").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\":\"Outra\",\"email\":\"" + c.email() + "\",\"senha\":\"segredo123\"}"))
                .andExpect(status().isConflict());

        mvc.perform(put("/api/me").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\":\"Nome Novo\",\"telefone\":\"+55 (11) 98888-0000\",\"salario\":5000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Nome Novo"))
                .andExpect(jsonPath("$.telefone").value("5511988880000"));
        mvc.perform(patch("/api/me/preferencias").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"perfilInvestidor\":\"agressivo\",\"onboarded\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.perfilInvestidor").value("agressivo"))
                .andExpect(jsonPath("$.onboarded").value(true));
    }

    @Test
    void transacoesSaldoEPainel() throws Exception {
        Conta c = cadastrar(null);
        long id = criarGasto(c, "150.50", false);

        // categoria nova criada junto com a receita
        mvc.perform(post("/api/transacoes").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipo\":\"ENTRADA\",\"novaCategoria\":\"Freelance\",\"valor\":1000,\"data\":\"" + LocalDate.now() + "\",\"recebido\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.categoria").value("Freelance"));

        String mes = LocalDate.now().toString().substring(0, 7);
        mvc.perform(get("/api/dashboard").param("mes", mes).header("Authorization", bearer(c)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalEntradas").value(1000.0))
                .andExpect(jsonPath("$.totalGastos").value(150.5))
                .andExpect(jsonPath("$.saldoAtual").value(1000.0))       // gasto ainda não pago
                .andExpect(jsonPath("$.saldoProjetado").value(849.5))
                .andExpect(jsonPath("$.ultimosSeisMeses.length()").value(6))
                .andExpect(jsonPath("$.regra502030.limiteCustos").value(500.0));

        mvc.perform(patch("/api/transacoes/" + id + "/situacao").header("Authorization", bearer(c))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"concluida\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pago").value(true));
        mvc.perform(get("/api/dashboard").param("mes", mes).header("Authorization", bearer(c)))
                .andExpect(jsonPath("$.saldoAtual").value(849.5));

        mvc.perform(delete("/api/transacoes/" + id).header("Authorization", bearer(c))).andExpect(status().isNoContent());
        mvc.perform(get("/api/transacoes").param("tipo", "GASTO").header("Authorization", bearer(c)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void validacoesDeTransacao() throws Exception {
        Conta c = cadastrar(null);
        String hoje = LocalDate.now().toString();
        mvc.perform(post("/api/transacoes").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipo\":\"GASTO\",\"categoriaId\":" + categoria(c, "Moradia") + ",\"valor\":0,\"data\":\"" + hoje + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0]").value("Informe um valor maior que zero."));
        // categoria de receita num gasto
        mvc.perform(post("/api/transacoes").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipo\":\"GASTO\",\"categoriaId\":" + categoria(c, "Salário") + ",\"valor\":10,\"data\":\"" + hoje + "\",\"dataVencimento\":\"" + hoje + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros[0]").value("Escolha uma categoria compatível com o tipo."));
    }

    @Test
    void umUsuarioNaoVeNemMexeNosDadosDoOutro() throws Exception {
        Conta a = cadastrar(null);
        Conta b = cadastrar(null);
        long idDeA = criarGasto(a, "99.90", false);

        mvc.perform(get("/api/transacoes").header("Authorization", bearer(b))).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(delete("/api/transacoes/" + idDeA).header("Authorization", bearer(b))).andExpect(status().isNotFound());
        mvc.perform(patch("/api/transacoes/" + idDeA + "/situacao").header("Authorization", bearer(b))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"concluida\":true}"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/transacoes").header("Authorization", bearer(a))).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void simulacaoAtualizaSemDuplicar() throws Exception {
        Conta c = cadastrar(null);
        String corpo = "{\"tipo\":\"cdb\",\"aporteInicial\":15000,\"aporteMensal\":2000,\"prazo\":12,\"params\":{\"pctCdi\":100}}";
        String json = mvc.perform(post("/api/simulacoes").header("Authorization", bearer(c))
                        .contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.resultado.liquido").value(41800.0))
                .andExpect(jsonPath("$.comparativo.length()").value(8))
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(json, "$.simulacao.id")).longValue();

        mvc.perform(put("/api/simulacoes/" + id).header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content(corpo.replace("\"prazo\":12", "\"prazo\":24")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.simulacao.prazo").value(24));
        mvc.perform(get("/api/simulacoes").header("Authorization", bearer(c)))
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(delete("/api/simulacoes/" + id).header("Authorization", bearer(c))).andExpect(status().isNoContent());
    }

    @Test
    void relatorioDoPeriodo() throws Exception {
        Conta c = cadastrar(null);
        criarGasto(c, "80", true);
        String mes = LocalDate.now().toString().substring(0, 7);
        mvc.perform(post("/api/relatorios").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"de\":\"" + mes + "\",\"ate\":\"" + mes + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalGastos").value(80.0))
                .andExpect(jsonPath("$.itens[0].situacao").value("Paga"));
        mvc.perform(post("/api/relatorios").header("Authorization", bearer(c)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"de\":\"2026-12\",\"ate\":\"2026-01\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void botRegistraUmaVezSoPorMensagem() throws Exception {
        Conta c = cadastrar("5511977776666");
        String corpo = """
                {"telefone":"+55 11 97777-6666","mensagemId":"SM-%s","mensagem":"gastei 32 no almoço",
                 "tipo":"GASTO","valor":32,"categoria":"alimentacao"}
                """.formatted(UUID.randomUUID());

        mvc.perform(post("/api/bot/lancamentos").contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isUnauthorized()); // sem a chave do bot
        mvc.perform(post("/api/bot/lancamentos").header("X-Api-Key", "chave-do-bot-de-teste")
                        .contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.duplicada").value(false))
                .andExpect(jsonPath("$.transacao.origem").value("WHATSAPP"));
        mvc.perform(post("/api/bot/lancamentos").header("X-Api-Key", "chave-do-bot-de-teste")
                        .contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicada").value(true));

        mvc.perform(get("/api/transacoes").header("Authorization", bearer(c))).andExpect(jsonPath("$.length()").value(1));
        // o token de usuário não abre as rotas do bot
        mvc.perform(get("/api/bot/resumo").param("telefone", c.telefone()).header("Authorization", bearer(c)))
                .andExpect(status().isForbidden());
    }

    @Test
    void botRecusaNumeroDesconhecido() throws Exception {
        MvcResult r = mvc.perform(post("/api/bot/lancamentos").header("X-Api-Key", "chave-do-bot-de-teste")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"telefone\":\"5599900000000\",\"mensagemId\":\"SM-" + UUID.randomUUID()
                                + "\",\"mensagem\":\"gastei 10\",\"tipo\":\"GASTO\",\"valor\":10,\"categoria\":\"Lazer\"}"))
                .andExpect(status().isNotFound()).andReturn();
        assertThat(r.getResponse().getContentAsString()).contains("Número não identificado");
    }
}
