// Dados do usuário logado, vindos da API.
// As telas recebem "db" (as listas, no mesmo formato de antes) e "acoes" (as operações, que chamam a API).
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api, mensagensDeErro, transacaoParaApi } from './api';
import { processar } from './bot';
import { uid } from './lib';

/* A conversa da prévia do assistente continua só no navegador: o bot de verdade é o finwise-bot. */
const chaveConversa = (userId) => 'fw_chat_' + userId;
function lerConversa(userId) {
  try { const c = JSON.parse(localStorage.getItem(chaveConversa(userId)) || 'null'); return { chat: Array.isArray(c?.chat) ? c.chat : [], estado: c?.estado ?? null }; }
  catch { return { chat: [], estado: null }; }
}

const porData = (a, b) => b.data.localeCompare(a.data) || (b.criadoEm || '').localeCompare(a.criadoEm || '');
const porAtualizacao = (a, b) => (b.atualizadoEm || b.criadoEm || '').localeCompare(a.atualizadoEm || a.criadoEm || '');

/** Validação rápida no navegador, antes de chamar a API (a API valida de novo). RN003 / RI002. */
function validarTransacao(f, nova, categorias) {
  const e = [];
  if (!(Number(f.valor) > 0)) e.push('Informe um valor maior que zero.');
  if (!f.data) e.push('Informe a data.');
  if (!(nova || '').trim()) {
    const c = categorias.find((x) => x.id === f.categoriaId);
    if (!c || c.tipo !== f.tipo) e.push('Escolha uma categoria compatível com o tipo.');
  }
  if (f.tipo === 'GASTO' && !f.dataVencimento) e.push('Informe a data de vencimento.');
  return e;
}

export function useDados(user, setUser, toast) {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(null);
  const [listas, setListas] = useState({ transacoes: [], categorias: [], simulacoes: [], relatorios: [] });
  const [conversa, setConversa] = useState(() => lerConversa(user.id));

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [transacoes, categorias, simulacoes, relatorios] = await Promise.all([api.transacoes(), api.categorias(), api.simulacoes(), api.relatorios()]);
      setListas({ transacoes, categorias, simulacoes, relatorios });
    } catch (x) {
      setErro(mensagensDeErro(x)[0]);
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar, user.id]);
  useEffect(() => { try { localStorage.setItem(chaveConversa(user.id), JSON.stringify(conversa)); } catch { /* sem armazenamento */ } }, [conversa, user.id]);

  const db = useMemo(() => ({
    ...listas, chat: conversa.chat, estado: conversa.estado, perfil: user.perfil, onboarded: user.onboarded,
  }), [listas, conversa, user.perfil, user.onboarded]);
  // referência sempre atual, para ações disparadas em sequência (ex.: várias mensagens no assistente)
  const dbRef = useRef(db);
  dbRef.current = db;

  const falhou = useCallback((x) => { toast(mensagensDeErro(x)[0], 'erro'); return false; }, [toast]);

  /* Funções que só mexem no estado local depois que a API confirmou. */
  const setLista = (k, fn) => setListas((l) => ({ ...l, [k]: fn(l[k]) }));
  const guardarTransacao = (t) => setLista('transacoes', (l) => [t, ...l.filter((x) => x.id !== t.id)].sort(porData));
  const garantirCategoria = async (categoriaId) => {
    if (!dbRef.current.categorias.some((c) => c.id === categoriaId)) {
      try { const categorias = await api.categorias(); setLista('categorias', () => categorias); } catch { /* a lista atualiza no próximo carregamento */ }
    }
  };

  const acoes = useMemo(() => ({
    recarregar: carregar,

    /** Cria ou edita (f.id) uma transação. Devolve a lista de erros (vazia = salvou). */
    async salvarTransacao(f, nova = '') {
      const erros = validarTransacao(f, nova, dbRef.current.categorias);
      if (erros.length) return erros;
      try {
        const corpo = transacaoParaApi(f, nova);
        const t = f.id ? await api.atualizarTransacao(f.id, corpo) : await api.criarTransacao(corpo);
        guardarTransacao(t);
        await garantirCategoria(t.categoriaId);
        return [];
      } catch (x) {
        return mensagensDeErro(x);
      }
    },

    async excluirTransacao(t) {
      try {
        await api.excluirTransacao(t.id);
        setLista('transacoes', (l) => l.filter((x) => x.id !== t.id));
        return true;
      } catch (x) { return falhou(x); }
    },

    /** "Desfazer" de uma exclusão: grava de novo os mesmos dados (o registro ganha um ID novo). */
    async restaurarTransacao(t) {
      try {
        guardarTransacao(await api.criarTransacao(transacaoParaApi({ ...t, valor: String(t.valor) })));
        return true;
      } catch (x) { return falhou(x); }
    },

    /** Pago/recebido. Sem "concluida", inverte a situação atual. */
    async alternarSituacao(t, concluida) {
      const atual = t.tipo === 'GASTO' ? !!t.pago : !!t.recebido;
      try {
        guardarTransacao(await api.situacaoTransacao(t.id, concluida ?? !atual));
        return true;
      } catch (x) { return falhou(x); }
    },

    /** Calcula e salva (id = atualiza a mesma simulação). Devolve { erros } ou { resultado, comparativo, simulacao }. */
    async salvarSimulacao(corpo, id) {
      try {
        const r = await api.salvarSimulacao(id, corpo);
        setLista('simulacoes', (l) => [r.simulacao, ...l.filter((x) => x.id !== r.simulacao.id)].sort(porAtualizacao));
        return { erros: [], ...r };
      } catch (x) {
        return { erros: mensagensDeErro(x) };
      }
    },

    async excluirSimulacao(s) {
      try {
        await api.excluirSimulacao(s.id);
        setLista('simulacoes', (l) => l.filter((x) => x.id !== s.id));
        return true;
      } catch (x) { return falhou(x); }
    },

    async restaurarSimulacao(s) {
      const corpo = { tipo: s.tipo, aporteInicial: s.aporteInicial, aporteMensal: s.aporteMensal, prazo: s.prazo, params: s.params, mercado: s.mercado };
      const r = await this.salvarSimulacao(corpo, null);
      if (r.erros.length) toast(r.erros[0], 'erro');
    },

    /** Gera o relatório do período (AAAA-MM). Devolve { erros } ou { relatorio }. */
    async gerarRelatorio(de, ate) {
      try {
        const relatorio = await api.gerarRelatorio(de, ate);
        setLista('relatorios', (l) => [relatorio, ...l]);
        return { erros: [], relatorio };
      } catch (x) {
        return { erros: mensagensDeErro(x) };
      }
    },

    async excluirRelatorio(r) {
      try {
        await api.excluirRelatorio(r.id);
        setLista('relatorios', (l) => l.filter((x) => x.id !== r.id));
        return true;
      } catch (x) { return falhou(x); }
    },

    /** Perfil de investidor e apresentação inicial. */
    async preferencias(p) {
      try { setUser(await api.preferencias(p)); return true; } catch (x) { return falhou(x); }
    },

    /** Conversa da prévia do assistente (fica no navegador). fn recebe { chat, estado } e devolve o novo. */
    atualizarConversa(fn) {
      setConversa((c) => fn(c));
    },

    /**
     * Prévia do assistente: o bot roda no navegador (bot.js) e os lançamentos que ele criar são gravados na API.
     */
    async processarAssistente(msg) {
      const antes = dbRef.current;
      const depois = processar(antes, msg, user);
      setConversa({ chat: depois.chat, estado: depois.estado });
      const ids = new Set(antes.transacoes.map((t) => t.id));
      for (const t of depois.transacoes.filter((x) => !ids.has(x.id))) {
        try {
          guardarTransacao(await api.criarTransacao(transacaoParaApi({ ...t, valor: String(t.valor) })));
        } catch (x) {
          const aviso = 'Não consegui salvar este lançamento no servidor: ' + mensagensDeErro(x)[0];
          setConversa((c) => ({ ...c, chat: [...c.chat, { id: uid(), de: 'bot', texto: aviso, agora: new Date().toISOString() }] }));
        }
      }
    },
  }), [carregar, falhou, setUser, toast, user]); // eslint-disable-line react-hooks/exhaustive-deps

  return { db, acoes, carregando, erro };
}
