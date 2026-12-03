import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard, TrendingDown, TrendingUp, FileText, Lightbulb, Calculator, MessageCircle, UserRound,
  LogOut, Plus, Palette, MoreHorizontal, Eye, EyeOff, Check, ShieldCheck, Smartphone, PieChart, Sun, Moon, Monitor, RefreshCw,
} from 'lucide-react';
import { uid, brl } from './lib';
import { api, token, mensagensDeErro } from './api';
import { useDados } from './dados';
import { useAparencia, TEMAS, CORES, SOMBRAS } from './aparencia';
import { Modal, Erros, Avisos, Segmentos, useFora } from './ui';
import TransacaoForm from './components/TransacaoForm';
import Fita from './components/Fita';
import Dashboard from './pages/Dashboard';
import Transacoes from './pages/Transacoes';
import Relatorios from './pages/Relatorios';
import Sugestoes, { PERFIS } from './pages/Sugestoes';
import Simulador from './pages/Simulador';
import Assistente from './pages/WhatsApp';

const PAGINAS = [
  { id: 'painel', rot: 'Painel', Icon: LayoutDashboard, grupo: 'dia' },
  { id: 'gastos', rot: 'Meus gastos', curto: 'Gastos', Icon: TrendingDown, grupo: 'dia' },
  { id: 'receitas', rot: 'Minhas receitas', curto: 'Receitas', Icon: TrendingUp, grupo: 'dia' },
  { id: 'relatorios', rot: 'Relatórios', Icon: FileText, grupo: 'dia' },
  { id: 'sugestoes', rot: 'Sugestões', Icon: Lightbulb, grupo: 'plan' },
  { id: 'simulador', rot: 'Simular investimento', Icon: Calculator, grupo: 'plan' },
  { id: 'assistente', rot: 'Assistente', Icon: MessageCircle, grupo: 'plan', selo: 'Prévia' },
  { id: 'perfil', rot: 'Perfil e aparência', Icon: UserRound, grupo: 'conta' },
];
const ICONE_TEMA = { claro: Sun, escuro: Moon, sistema: Monitor };
const iniciais = (nome = '') => nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || 'FW';

/* A página atual fica no endereço (#/gastos), então recarregar ou usar "voltar" mantém o usuário onde estava. */
const paginaDoHash = () => { const id = window.location.hash.replace(/^#\/?/, ''); return PAGINAS.some((p) => p.id === id) ? id : 'painel'; };
function usePagina() {
  const [pag, setPag] = useState(paginaDoHash);
  useEffect(() => { const fn = () => setPag(paginaDoHash()); window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn); }, []);
  const ir = useCallback((id) => { if (window.location.hash !== '#/' + id) window.location.hash = '/' + id; setPag(id); window.scrollTo({ top: 0 }); }, []);
  return [pag, ir];
}

export default function App() {
  const [user, setUser] = useState(null);
  // Com token salvo, confere na API se o login ainda vale antes de mostrar a tela.
  const [iniciando, setIniciando] = useState(() => !!token.get());
  const [aparencia, mudarAparencia] = useAparencia();
  const [avisos, setAvisos] = useState([]);
  const toast = useCallback((msg, tipo = 'ok', acao) => setAvisos((t) => [...t.slice(-2), { id: uid(), msg, tipo, acao }]), []);
  const remover = useCallback((id) => setAvisos((t) => t.filter((x) => x.id !== id)), []);

  useEffect(() => {
    if (!token.get()) return;
    api.eu().then(setUser).catch(() => token.limpar()).finally(() => setIniciando(false));
  }, []);
  useEffect(() => {
    const expirou = () => { setUser(null); toast('Sua sessão expirou. Entre novamente.', 'erro'); };
    window.addEventListener('fw:sessao-expirada', expirou);
    return () => window.removeEventListener('fw:sessao-expirada', expirou);
  }, [toast]);

  const A = { aparencia, mudarAparencia };
  if (iniciando) return <div className="carregando-app" role="status"><span className="marca">Fin<b>Wise</b></span><span>Carregando…</span></div>;
  return (
    <>
      {user ? <Shell key={user.id} user={user} setUser={setUser} toast={toast} {...A} /> : <Entrada onAuth={setUser} {...A} />}
      <Avisos lista={avisos} remover={remover} />
    </>
  );
}

/* ====================================================================== */
/* Aparência                                                              */
/* ====================================================================== */
function PainelAparencia({ aparencia, mudarAparencia }) {
  return (
    <div className="aparencia">
      <div>
        <span>Tema</span>
        <Segmentos cheio rotulo="Tema" valor={aparencia.tema} onChange={(v) => mudarAparencia('tema', v)}
          opcoes={TEMAS.map((t) => ({ ...t, Icone: ICONE_TEMA[t.id] }))} />
      </div>
      <div>
        <span>Cor de destaque</span>
        <div className="cores" role="group" aria-label="Cor de destaque">
          {CORES.map((c) => (
            <button key={c.id} type="button" className="cor" style={{ '--c': c.hex }} aria-pressed={aparencia.cor === c.id} aria-label={c.rot} title={c.rot} onClick={() => mudarAparencia('cor', c.id)}>
              {aparencia.cor === c.id && <Check size={15} strokeWidth={3} />}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span>Sombras</span>
        <Segmentos cheio rotulo="Sombras" valor={aparencia.sombra} onChange={(v) => mudarAparencia('sombra', v)} opcoes={SOMBRAS} />
      </div>
    </div>
  );
}

function BotaoAparencia(props) {
  const [aberto, setAberto] = useState(false);
  const ref = useFora(aberto, () => setAberto(false));
  const Ic = ICONE_TEMA[props.aparencia.tema] || Palette;
  return (
    <div className="ancora" ref={ref}>
      <button type="button" className="icone borda" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} aria-label="Aparência"><Ic size={18} /></button>
      {aberto && <div className="suspenso" role="dialog" aria-label="Aparência"><div className="suspenso-titulo">Aparência</div><PainelAparencia {...props} /></div>}
    </div>
  );
}

/* ====================================================================== */
/* Entrar / criar conta                                                   */
/* ====================================================================== */
const EXEMPLO = { renda: 5000, custos: 2350, sobra: 2650, paraInvestir: 1590, paraReserva: 1060 };

function Entrada({ onAuth, ...aparencia }) {
  const [modo, setModo] = useState('login');
  const [f, setF] = useState({ nome: '', email: '', senha: '', telefone: '', salario: '' });
  const [verSenha, setVerSenha] = useState(false);
  const [erros, setErros] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const cad = modo === 'cadastro';

  const enviar = async (e) => {
    e.preventDefault();
    const er = [];
    if (cad && f.nome.trim().length < 2) er.push('Informe seu nome.');
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) er.push('Informe um e-mail válido.');
    if (f.senha.length < 6) er.push('A senha precisa ter pelo menos 6 caracteres.');
    if (cad && f.telefone && f.telefone.replace(/\D/g, '').length < 12) er.push('Informe o WhatsApp com código do país e DDD, ex.: 5511999999999.');
    if (cad && f.salario !== '' && Number(f.salario) < 0) er.push('O salário não pode ser negativo.');
    if (er.length) return setErros(er);
    setBusy(true);
    try { onAuth(cad ? await api.cadastrar(f) : await api.entrar(f.email, f.senha)); }
    catch (x) { setErros(mensagensDeErro(x)); setBusy(false); }
  };

  return (
    <div className="entrada">
      <aside className="entrada-lado">
        <span className="marca">Fin<b>Wise</b></span>
        <div className="entrada-tese">
          <h1>Cada real com um destino antes do mês começar.</h1>
          <p>Registre gastos e receitas, veja seu saldo atual e projetado e acompanhe a regra <span className="nowrap">50-30-20</span> mês a mês.</p>
          <div className="painel entrada-demo" aria-hidden="true">
            <div className="regra-cab"><h2>Renda de {brl(EXEMPLO.renda)}</h2><p>Exemplo</p></div>
            <Fita r={EXEMPLO} />
            <div className="regra-legenda">
              <div><h3><i style={{ background: 'var(--custos)' }} />Custos</h3><p>{brl(EXEMPLO.custos)}</p></div>
              <div><h3><i style={{ background: 'var(--acc)' }} />Investir</h3><p>{brl(EXEMPLO.paraInvestir)}</p></div>
              <div><h3><i style={{ background: 'color-mix(in oklab, var(--acc) 45%, var(--sup))' }} />Reserva</h3><p>{brl(EXEMPLO.paraReserva)}</p></div>
            </div>
          </div>
        </div>
        <div className="entrada-pe">
          <span><PieChart size={16} />Painel com saldo atual e projetado</span>
          <span><Smartphone size={16} />Registro pelo WhatsApp em breve</span>
          <span><ShieldCheck size={16} />Seus dados só na sua conta</span>
        </div>
      </aside>

      <div className="entrada-form-wrap">
        <div className="acoes"><BotaoAparencia {...aparencia} /></div>
        <form className="entrada-form" onSubmit={enviar} noValidate>
          <Segmentos cheio rotulo="Entrar ou criar conta" valor={modo} onChange={(m) => { setModo(m); setErros([]); }}
            opcoes={[{ id: 'login', rot: 'Entrar' }, { id: 'cadastro', rot: 'Criar conta' }]} />
          <h2>{cad ? 'Crie sua conta' : 'Bem-vindo de volta'}</h2>
          <p>{cad ? 'Leva menos de um minuto. Você pode completar o resto depois.' : 'Entre para ver o resumo do seu mês.'}</p>
          {cad && <label>Nome<input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoComplete="name" /></label>}
          <label>E-mail<input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" inputMode="email" /></label>
          <label>Senha
            <div className="senha">
              <input type={verSenha ? 'text' : 'password'} value={f.senha} onChange={(e) => set('senha', e.target.value)} autoComplete={cad ? 'new-password' : 'current-password'} />
              <button type="button" className="icone" onClick={() => setVerSenha((v) => !v)} aria-label={verSenha ? 'Ocultar senha' : 'Mostrar senha'}>{verSenha ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </div>
          </label>
          {cad && (
            <div className="duas">
              <label>WhatsApp <span className="dica">Opcional</span><input value={f.telefone} onChange={(e) => set('telefone', e.target.value)} placeholder="5511999999999" inputMode="tel" autoComplete="tel" /></label>
              <label>Renda mensal <span className="dica">Opcional</span><input type="number" min="0" step="0.01" inputMode="decimal" value={f.salario} onChange={(e) => set('salario', e.target.value)} /></label>
            </div>
          )}
          <Erros lista={erros} />
          <button className="btn cheio" disabled={busy}>{busy ? 'Aguarde…' : cad ? 'Criar conta' : 'Entrar'}</button>
        </form>
      </div>
    </div>
  );
}

/* ====================================================================== */
/* Onboarding (primeiro acesso)                                           */
/* ====================================================================== */
function Onboarding({ onFim }) {
  const [i, setI] = useState(0);
  const [perfil, setPerfil] = useState('moderado');
  const passos = [
    { t: 'Seu painel do mês', c: 'O painel mostra o saldo atual (o que já entrou e saiu) e o projetado (incluindo contas pendentes e receitas previstas). Use as setas de mês e o filtro de categoria para explorar.' },
    { t: 'A regra 50-30-20', c: 'O FinWise compara seus gastos com um orçamento simples: até 50% da renda para custos e necessidades, 30% para investimentos e 20% para a reserva de emergência.', fita: true },
    { t: 'Qual é o seu perfil de investidor?', c: 'Ele orienta as sugestões e onde aplicar a parte de investimentos. Dá para mudar depois em Sugestões.' },
  ];
  const p = passos[i];
  return (
    <Modal titulo="Bem-vindo ao FinWise" onClose={() => onFim(perfil)}>
      {(fechar) => (
        <div className="onb">
          <div className="passos" aria-label={`Passo ${i + 1} de 3`}>{passos.map((_, k) => <i key={k} className={k <= i ? 'feito' : ''} />)}</div>
          <h3>{p.t}</h3>
          <p>{p.c}</p>
          {p.fita && <Fita r={{ renda: 4000, custos: 1800, paraInvestir: 1320, paraReserva: 880 }} />}
          {i === 2 && (
            <div className="perfis" role="radiogroup">
              {Object.entries(PERFIS).map(([k, v]) => (
                <label key={k} className={'perfil' + (perfil === k ? ' sel' : '')}>
                  <input type="radio" name="perfil-onb" checked={perfil === k} onChange={() => setPerfil(k)} />
                  <b>{v.nome}<span className="marcador" /></b><span>{v.desc}</span>
                </label>
              ))}
            </div>
          )}
          <div className="onb-acoes">
            {i > 0 ? <button type="button" className="btn fant" onClick={() => setI(i - 1)}>Voltar</button> : <button type="button" className="btn fant" onClick={fechar}>Pular</button>}
            {i < 2 ? <button type="button" className="btn" onClick={() => setI(i + 1)}>Continuar</button> : <button type="button" className="btn" onClick={fechar}>Começar a usar</button>}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ====================================================================== */
/* Perfil e aparência                                                     */
/* ====================================================================== */
function Perfil({ user, setUser, toast, aparencia, mudarAparencia, onSair }) {
  const [f, setF] = useState({ nome: user.nome, telefone: user.telefone || '', salario: user.salario ?? '' });
  const [erros, setErros] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const salvar = async (e) => {
    e.preventDefault();
    if (busy) return;
    const er = [];
    if (f.nome.trim().length < 2) er.push('Informe seu nome.');
    if (f.telefone && f.telefone.replace(/\D/g, '').length < 12) er.push('Informe o WhatsApp com código do país e DDD, ex.: 5511999999999.');
    if (f.salario !== '' && Number(f.salario) < 0) er.push('A renda mensal não pode ser negativa.');
    if (er.length) return setErros(er);
    setBusy(true);
    try { setUser(await api.atualizarPerfil(f)); setErros([]); toast('Perfil atualizado.'); }
    catch (x) { setErros(mensagensDeErro(x)); }
    finally { setBusy(false); }
  };
  return (
    <>
      <header className="cabecalho"><div><h1>Perfil e aparência</h1><p>Seus dados de contato e como o FinWise aparece neste dispositivo.</p></div></header>
      <div className="perfil-grade">
        <form className="painel" onSubmit={salvar} noValidate>
          <div className="painel-cab"><h2>Seus dados</h2></div>
          <div className="painel-corpo form">
            <label>Nome<input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoComplete="name" /></label>
            <label>E-mail<input value={user.email} disabled /></label>
            <div className="duas">
              <label>WhatsApp <span className="dica">Para o assistente reconhecer você</span><input value={f.telefone} onChange={(e) => set('telefone', e.target.value)} placeholder="5511999999999" inputMode="tel" /></label>
              <label>Renda mensal <span className="dica">Usada quando o mês não tem receitas</span><input type="number" min="0" step="0.01" inputMode="decimal" value={f.salario} onChange={(e) => set('salario', e.target.value)} /></label>
            </div>
            <Erros lista={erros} />
            <div className="acoes"><button className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar alterações'}</button></div>
          </div>
        </form>
        <div className="coluna">
          <section className="painel">
            <div className="painel-cab"><div><h2>Aparência</h2><p>Fica salva neste navegador.</p></div></div>
            <div className="painel-corpo"><PainelAparencia aparencia={aparencia} mudarAparencia={mudarAparencia} /></div>
          </section>
          <section className="painel">
            <div className="painel-corpo" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
              <div><h3>Sair da conta</h3><p className="mut" style={{ fontSize: '.86rem' }}>Seus registros continuam salvos.</p></div>
              <button type="button" className="btn sec" onClick={onSair}><LogOut size={16} />Sair</button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

/* ====================================================================== */
/* Estrutura do app logado                                                */
/* ====================================================================== */
function NovoLancamento({ onEscolher }) {
  const [aberto, setAberto] = useState(false);
  const ref = useFora(aberto, () => setAberto(false));
  const escolher = (t) => { setAberto(false); onEscolher(t); };
  return (
    <div className="ancora esconder-cel" ref={ref}>
      <button type="button" className="btn" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} aria-haspopup="menu"><Plus size={17} />Novo lançamento</button>
      {aberto && (
        <div className="suspenso" role="menu">
          <button type="button" role="menuitem" className="item" onClick={() => escolher('GASTO')}><span className="ic out"><TrendingDown size={17} /></span><span>Gasto<small>Compra, conta ou boleto</small></span></button>
          <button type="button" role="menuitem" className="item" onClick={() => escolher('ENTRADA')}><span className="ic in"><TrendingUp size={17} /></span><span>Receita<small>Salário, rendimento ou extra</small></span></button>
        </div>
      )}
    </div>
  );
}

function FolhaMais({ pag, ir, onFechar, onSair }) {
  const [saindo, setSaindo] = useState(false);
  const fechar = (depois) => { setSaindo(true); window.setTimeout(() => { onFechar(); depois?.(); }, 190); };
  useEffect(() => { const fn = (e) => e.key === 'Escape' && fechar(); document.addEventListener('keydown', fn); return () => document.removeEventListener('keydown', fn); });
  const itens = PAGINAS.filter((p) => !['painel', 'gastos', 'receitas'].includes(p.id));
  return (
    <>
      <div className={'folha-cortina' + (saindo ? ' saindo' : '')} onClick={() => fechar()} />
      <div className={'folha' + (saindo ? ' saindo' : '')} role="dialog" aria-label="Mais opções">
        <div className="folha-alca" />
        <nav className="nav">
          {itens.map(({ id, rot, Icon, selo }) => (
            <button key={id} type="button" className="nav-item" aria-current={pag === id ? 'page' : undefined} onClick={() => fechar(() => ir(id))}>
              <Icon size={20} />{rot}{selo && <span className="selo acc">{selo}</span>}
            </button>
          ))}
          <button type="button" className="nav-item" onClick={() => fechar(onSair)}><LogOut size={20} />Sair</button>
        </nav>
      </div>
    </>
  );
}

function Shell({ user, setUser, toast, aparencia, mudarAparencia }) {
  const { db, acoes, carregando, erro } = useDados(user, setUser, toast);
  const [pag, ir] = usePagina();
  const [novo, setNovo] = useState(null); // 'GASTO' | 'ENTRADA'
  const [mais, setMais] = useState(false);
  const [rolou, setRolou] = useState(false);
  useEffect(() => { const fn = () => setRolou(window.scrollY > 4); fn(); window.addEventListener('scroll', fn, { passive: true }); return () => window.removeEventListener('scroll', fn); }, []);

  const sairDaConta = () => { api.sair(); setUser(null); window.location.hash = ''; };
  const salvarNovo = (fechar) => async (f, nova) => {
    const erros = await acoes.salvarTransacao(f, nova);
    if (erros.length) return erros;
    toast(f.tipo === 'GASTO' ? 'Gasto registrado.' : 'Receita registrada.');
    fechar();
    return [];
  };

  const P = { db, acoes, user, toast, ir, novo: setNovo };
  const atual = PAGINAS.find((p) => p.id === pag);
  const grupos = [['dia', null], ['plan', 'Planejamento'], ['conta', 'Conta']];

  return (
    <div className="app">
      <aside className="lateral">
        <button type="button" className="marca" onClick={() => ir('painel')} aria-label="FinWise, ir para o painel">Fin<b>Wise</b></button>
                <div className="lateral-rolagem">
          {grupos.map(([g, titulo]) => (
            <nav key={g} className="nav" aria-label={titulo || 'Principal'}>
              {titulo && <div className="nav-grupo">{titulo}</div>}
              {PAGINAS.filter((p) => p.grupo === g).map(({ id, rot, Icon, selo }) => (
                <button key={id} type="button" className="nav-item" aria-current={pag === id ? 'page' : undefined} onClick={() => ir(id)}>
                  <Icon size={18} /><span>{rot}</span>{selo && <span className="selo">{selo}</span>}
                </button>
              ))}
            </nav>
          ))}
        </div>
        <div className="lateral-pe">
          <button type="button" className="usuario" onClick={() => ir('perfil')} title="Abrir perfil">
            <span className="avatar" aria-hidden="true">{iniciais(user.nome)}</span>
            <div><span>{user.nome}</span><small>{user.email}</small></div>
          </button>
          <button type="button" className="nav-item" onClick={sairDaConta}><LogOut size={18} /><span>Sair</span></button>
        </div>
      </aside>

      <div className="principal">
        <header className={'barra' + (rolou ? ' rolou' : '')}>
          <button type="button" className="marca" onClick={() => ir('painel')} aria-label="FinWise, ir para o painel">Fin<b>Wise</b></button>
          <span className="barra-titulo">{atual?.rot}</span>
          <div className="barra-acoes">
            <NovoLancamento onEscolher={setNovo} />
            <BotaoAparencia aparencia={aparencia} mudarAparencia={mudarAparencia} />
          </div>
        </header>

        <main className="conteudo" id="conteudo">
          {carregando && pag !== 'perfil' && <div className="carregando" role="status"><span className="giro" aria-hidden="true" />Carregando seus dados…</div>}
          {!carregando && erro && pag !== 'perfil' && (
            <div className="painel falha-carga" role="alert">
              <h2>Não foi possível carregar seus dados</h2>
              <p>{erro}</p>
              <button type="button" className="btn" onClick={acoes.recarregar}><RefreshCw size={16} />Tentar de novo</button>
            </div>
          )}
          {!carregando && !erro && <>
          {pag === 'painel' && <Dashboard {...P} />}
          {pag === 'gastos' && <Transacoes key="g" tipo="GASTO" {...P} />}
          {pag === 'receitas' && <Transacoes key="r" tipo="ENTRADA" {...P} />}
          {pag === 'relatorios' && <Relatorios {...P} />}
          {pag === 'sugestoes' && <Sugestoes {...P} />}
          {pag === 'simulador' && <Simulador {...P} />}
          {pag === 'assistente' && <Assistente {...P} />}
          </>}
          {pag === 'perfil' && <Perfil user={user} setUser={setUser} toast={toast} aparencia={aparencia} mudarAparencia={mudarAparencia} onSair={sairDaConta} />}
        </main>
      </div>

      <nav className="abas" aria-label="Navegação">
        {[PAGINAS[0], PAGINAS[1]].map(({ id, curto, rot, Icon }) => (
          <button key={id} type="button" aria-current={pag === id ? 'page' : undefined} onClick={() => ir(id)}><Icon size={21} />{curto || rot}</button>
        ))}
        <button type="button" className="aba-nova" onClick={() => setNovo('GASTO')} aria-label="Novo lançamento"><Plus size={24} /></button>
        <button type="button" aria-current={pag === 'receitas' ? 'page' : undefined} onClick={() => ir('receitas')}><TrendingUp size={21} />Receitas</button>
        <button type="button" aria-current={!['painel', 'gastos', 'receitas'].includes(pag) ? 'page' : undefined} onClick={() => setMais(true)} aria-haspopup="dialog"><MoreHorizontal size={21} />Mais</button>
      </nav>
      {mais && <FolhaMais pag={pag} ir={ir} onFechar={() => setMais(false)} onSair={sairDaConta} />}

      {novo && (
        <Modal titulo="Novo lançamento" onClose={() => setNovo(null)}>
          {(fechar) => <TransacaoForm tipo={novo} trocarTipo categorias={db.categorias} onSalvar={salvarNovo(fechar)} onCancelar={fechar} />}
        </Modal>
      )}
      {!carregando && !erro && !user.onboarded && <Onboarding onFim={(perfil) => acoes.preferencias({ onboarded: true, perfilInvestidor: perfil })} />}
    </div>
  );
}
