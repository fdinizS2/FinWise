package com.finwise.finwise_api.service;

import com.finwise.finwise_api.dto.CategoriaDto;
import com.finwise.finwise_api.entity.CategoriaTransacao;
import com.finwise.finwise_api.entity.TipoTransacao;
import com.finwise.finwise_api.exception.ConflitoException;
import com.finwise.finwise_api.exception.DadosInvalidosException;
import com.finwise.finwise_api.exception.NaoEncontradoException;
import com.finwise.finwise_api.repository.CategoriaTransacaoRepository;
import com.finwise.finwise_api.repository.TransacaoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/** Categorias padrão do sistema + categorias criadas por cada usuário. */
@Service
public class CategoriaService {

    private final CategoriaTransacaoRepository categorias;
    private final TransacaoRepository transacoes;

    public CategoriaService(CategoriaTransacaoRepository categorias, TransacaoRepository transacoes) {
        this.categorias = categorias;
        this.transacoes = transacoes;
    }

    @Transactional(readOnly = true)
    public List<CategoriaDto.Resposta> listar(Long usuarioId) {
        return categorias.visiveisPara(usuarioId).stream().map(CategoriaDto.Resposta::de).toList();
    }

    /** Cria a categoria; se já existir uma com o mesmo nome e tipo, devolve a existente. */
    @Transactional
    public CategoriaDto.Resposta criar(Long usuarioId, CategoriaDto.Request req) {
        return CategoriaDto.Resposta.de(obterOuCriar(usuarioId, req.tipo(), req.descricao()));
    }

    @Transactional
    public void excluir(Long usuarioId, Long id) {
        CategoriaTransacao c = categorias.findById(id).filter(x -> x.visivelPara(usuarioId))
                .orElseThrow(() -> new NaoEncontradoException("Categoria não encontrada."));
        if (c.isPadrao()) throw new DadosInvalidosException("As categorias padrão não podem ser excluídas.");
        if (transacoes.existsByCategoriaId(id)) {
            throw new ConflitoException("Esta categoria tem lançamentos. Mude a categoria deles antes de excluir.");
        }
        categorias.delete(c);
    }

    /** Categoria que o usuário pode usar (padrão ou dele). Outra conta = "não encontrada" (RI001). */
    CategoriaTransacao buscarVisivel(Long usuarioId, Long id) {
        return categorias.findById(id).filter(c -> c.visivelPara(usuarioId))
                .orElseThrow(() -> new DadosInvalidosException("Escolha uma categoria válida."));
    }

    /** Procura pelo nome (sem diferenciar acentos e maiúsculas) entre as categorias visíveis do tipo. */
    Optional<CategoriaTransacao> buscarPorNome(Long usuarioId, TipoTransacao tipo, String nome) {
        String chave = Textos.chave(nome);
        return categorias.visiveisPara(usuarioId).stream()
                .filter(c -> c.getTipo() == tipo && Textos.chave(c.getDescricao()).equals(chave))
                .findFirst();
    }

    CategoriaTransacao obterOuCriar(Long usuarioId, TipoTransacao tipo, String nome) {
        String limpo = Textos.opcional(nome);
        if (limpo == null) throw new DadosInvalidosException("Informe o nome da categoria.");
        return buscarPorNome(usuarioId, tipo, limpo).orElseGet(() -> {
            CategoriaTransacao c = new CategoriaTransacao();
            c.setUsuarioId(usuarioId);
            c.setDescricao(limpo.replaceAll("\\s+", " "));
            c.setTipo(tipo);
            return categorias.save(c);
        });
    }

    List<CategoriaTransacao> visiveis(Long usuarioId) {
        return categorias.visiveisPara(usuarioId);
    }
}
