// ============================================================
//  PAINEL DO ADMINISTRADOR (só contas administradoras)
//  • Visão geral: online agora, contas ativas, entradas, pacotes,
//    vendas e moderação, com as contas ativas dos últimos 14 dias.
//  • Contas: busca, filtros e a ficha de cada conta (dados, inventário,
//    compras, IPs, contas no mesmo IP e histórico), com suspensão,
//    banimento, reativação e estorno.
//  • Atividade: registro de acessos e ações de todas as contas.
//  • Modo da aplicação (normal ou beta tester) com um clique, e a
//    marca de beta tester em cada conta.
//  Carregado sob demanda (import dinâmico): não pesa para quem só joga.
//  Quem decide tudo é o servidor (rotas /admin/*): aqui é só a tela.
// ============================================================
import { api, isAdmin, me as onlineMe } from './net/online.js';
import { icon, esc, sheet, toast, fmtMoney } from './ui.js';
import { COLLECTION_BY_ID, CARD_BY_UID, PRIZES, PACK_STYLE } from './data.js';
import { sfx } from './fx.js';

// estilo próprio, carregado só quando o painel abre
function carregarCss() {
  if (document.getElementById('adm-css')) return;
  const l = document.createElement('link');
  l.id = 'adm-css'; l.rel = 'stylesheet'; l.href = 'css/admin.css';
  document.head.appendChild(l);
}

const ui = { aba: 'geral', busca: '', filtro: 'todas', ordem: 'recentes', grupo: 'todos' };

// ---------------- formatação ----------------
const dt = t => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const dia = s => { const [, m, d] = String(s).split('-'); return `${d}/${m}`; };
function rel(t) {
  if (!t) return 'nunca';
  const s = (Date.now() - Date.parse(t)) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) { const d = Math.floor(s / 86400); return `há ${d} dia${d > 1 ? 's' : ''}`; }
  return new Date(t).toLocaleDateString('pt-BR');
}
const reais = c => fmtMoney((+c || 0) / 100);
const n = v => (+v || 0).toLocaleString('pt-BR');
const plural = (q, um, varios) => `${n(q)} ${q === 1 ? um : varios}`;

const SITUACAO = { ativo: 'Ativa', suspenso: 'Suspensa', banido: 'Banida' };
const pillSit = u => `<span class="adm-pill s-${esc(u.status)}">${SITUACAO[u.status] || esc(u.status)}</span>`;
const pillAdm = u => (u.admin ? `<span class="adm-pill s-admin">${icon.shield}Admin</span>` : '');
const pillBeta = u => (u.beta ? '<span class="adm-pill s-beta">Beta tester</span>' : '');
const inicial = nome => esc((String(nome || '?').trim()[0] || '?').toUpperCase());

// ---------------- eventos ----------------
const TIPOS = {
  cadastro: ['Criou a conta', 'user', 'acesso'],
  login: ['Entrou na conta', 'user', 'acesso'],
  acesso: ['Abriu o app', 'play', 'acesso'],
  login_falhou: ['Errou a senha', 'lock', 'alerta'],
  login_bloqueado: ['Tentou entrar com a conta bloqueada', 'lock', 'alerta'],
  pacote: ['Abriu um pacote', 'pack', 'jogo'],
  loja_troca: ['Trocou moedas por pacote', 'coin', 'jogo'],
  compra_simulada: ['Compra simulada (demonstração)', 'bag', 'jogo'],
  recompensa: ['Recompensa de partida', 'trophy', 'jogo'],
  pagamento_criado: ['Abriu um link de pagamento', 'bag', 'compra'],
  pagamento_creditado: ['Pagamento confirmado', 'check', 'compra'],
  estorno: ['Compra estornada', 'reset', 'alerta'],
  convite: ['Enviou um convite', 'swipe', 'social'],
  convite_resposta: ['Respondeu a um convite', 'swipe', 'social'],
  troca_concluida: ['Concluiu uma troca', 'swipe', 'social'],
  desistencia: ['Desistiu de uma partida', 'ball', 'social'],
  torneio_criado: ['Criou um torneio', 'trophy', 'social'],
  premio: ['Resgatou um prêmio', 'gift', 'compra'],
  debug: ['Usou o modo debug', 'bug', 'alerta'],
  suspensa: ['Conta suspensa', 'lock', 'moderacao'],
  banida: ['Conta banida', 'lock', 'moderacao'],
  reativada: ['Conta reativada', 'check', 'moderacao'],
  suspensao_fim: ['A suspensão terminou', 'clock', 'moderacao'],
  modo: ['Trocou o modo da aplicação', 'sparkle', 'moderacao'],
  beta_marcada: ['Virou beta tester', 'sparkle', 'moderacao'],
  beta_desmarcada: ['Deixou de ser beta tester', 'sparkle', 'moderacao'],
};
const MODO = { troca: 'troca de cartas', amistoso: 'amistoso', torneio: 'torneio' };
const MOTIVO = { partida: 'partida do Modo Clube', amistoso: 'amistoso', campeonato: 'campeonato' };
const nomeCarta = uid => CARD_BY_UID[uid]?.name || uid;
const somaCartas = l => (Array.isArray(l) ? l.reduce((s, it) => s + (+it.n || 1), 0) : 0);

function detalheDe(e) {
  const d = e.detalhe || {};
  const partes = [];
  switch (e.tipo) {
    case 'cadastro': if (d.beta) partes.push('com o beta tester ligado'); break;
    case 'modo': partes.push(d.modo === 'beta' ? 'ligou o beta tester' : 'voltou ao modo normal'); break;
    case 'beta_marcada': partes.push(d.automatico ? 'automático: conta criada com o beta ligado' : `por ${esc(d.por_nome || '?')}`); break;
    case 'beta_desmarcada': partes.push(`por ${esc(d.por_nome || '?')}`); break;
    case 'pacote':
      partes.push(`${PACK_STYLE[d.tipo]?.short || esc(d.tipo)} · ${esc(COLLECTION_BY_ID[d.colecao]?.short || d.colecao)}`);
      if (d.cartas?.length) partes.push(d.cartas.map(u => esc(nomeCarta(u))).join(', '));
      break;
    case 'loja_troca': partes.push(`Pacote ${PACK_STYLE[d.tipo]?.short || esc(d.tipo)}`); break;
    case 'compra_simulada': partes.push(`Oferta ${esc(d.oferta)}`); break;
    case 'recompensa': partes.push(`${esc(MOTIVO[d.motivo] || d.motivo)} · +${n(d.moedas)} moedas${d.pacote ? ` · pacote ${esc(PACK_STYLE[d.pacote]?.short || d.pacote)}` : ''}`); break;
    case 'pagamento_criado': partes.push(`${reais(d.valor)} · oferta ${esc(d.oferta)}`); break;
    case 'pagamento_creditado': partes.push(`${reais(d.valor)}${d.metodo ? ` · ${esc(d.metodo)}` : ''}`); break;
    case 'estorno': partes.push(`${reais(d.valor)} · por ${esc(d.por_nome || 'administrador')}`); break;
    case 'convite': partes.push(esc(MODO[d.modo] || d.modo)); break;
    case 'convite_resposta': partes.push(`${esc(MODO[d.modo] || d.modo)} · ${d.aceitar ? 'aceitou' : 'recusou'}`); break;
    case 'troca_concluida': partes.push(`deu ${plural(somaCartas(d.deu), 'carta', 'cartas')} e recebeu ${plural(somaCartas(d.recebeu), 'carta', 'cartas')}`); break;
    case 'desistencia': partes.push(d.tipo === 'torneio' ? 'partida de torneio' : 'amistoso'); break;
    case 'torneio_criado': partes.push(`${esc(d.nome)} · ${d.formato === 'pontos' ? 'pontos corridos' : 'mata-mata'} · ${plural(d.convidados, 'convidado', 'convidados')}`); break;
    case 'premio': partes.push(`${esc(PRIZES.find(p => p.id === d.premio)?.title || d.premio)}${d.fisico ? ' (prêmio físico)' : ''}`); break;
    case 'debug': partes.push([d.acao, d.colecao && COLLECTION_BY_ID[d.colecao]?.short, d.n && `n=${d.n}`, d.pct != null && `${Math.round(d.pct * 100)}%`, d.raridade, d.uid && nomeCarta(d.uid), d.cartas && `${d.cartas} cartas`].filter(Boolean).map(esc).join(' · ')); break;
    case 'suspensa': partes.push(`até ${dt(d.ate)} · por ${esc(d.por_nome || '?')}${d.motivo ? ` · “${esc(d.motivo)}”` : ''}`); break;
    case 'banida': partes.push(`por ${esc(d.por_nome || '?')}${d.motivo ? ` · “${esc(d.motivo)}”` : ''}`); break;
    case 'reativada': partes.push(`por ${esc(d.por_nome || '?')}${d.motivo ? ` · “${esc(d.motivo)}”` : ''}`); break;
    case 'login_bloqueado': partes.push(d.status === 'banido' ? 'conta banida' : 'conta suspensa'); break;
    default: break;
  }
  if (e.aparelho || e.ip) partes.push([e.aparelho, e.ip && `IP ${e.ip}`].filter(Boolean).map(esc).join(' · '));
  return partes.join('<br>');
}

/** Lista de eventos. comConta: mostra o nome da conta (atividade geral). */
function feed(eventos, { comConta = true } = {}) {
  if (!eventos.length) return '<p class="adm-vazio">Nenhum registro ainda.</p>';
  return `<ol class="adm-feed">${eventos.map(e => {
    const [rotulo, ic, grupo] = TIPOS[e.tipo] || [e.tipo, 'sparkle', 'jogo'];
    const det = detalheDe(e);
    return `<li class="adm-ev g-${grupo}">
      <span class="adm-ev-ic">${icon[ic] || icon.sparkle}</span>
      <div class="adm-ev-txt">
        <p><b>${esc(rotulo)}</b>${comConta && e.usuario ? ` · <button class="adm-link" data-conta="${esc(e.usuario)}">${esc(e.nome || 'conta removida')}</button>${e.status && e.status !== 'ativo' ? ` ${pillSit(e)}` : ''}` : ''}</p>
        ${det ? `<small>${det}</small>` : ''}
      </div>
      <time datetime="${esc(e.em)}" title="${esc(dt(e.em))}">${rel(e.em)}</time>
    </li>`;
  }).join('')}</ol>`;
}

const carregando = '<p class="adm-carregando"><span class="spinner"></span> Carregando…</p>';
const falha = ex => `<p class="adm-vazio">${esc(ex.message || 'Não foi possível carregar.')} <button class="adm-link" data-adm-tentar>Tentar de novo</button></p>`;

// ============================================================
//  TELA
// ============================================================
export function adminView(app, root) {
  carregarCss();
  if (!isAdmin()) {
    root.innerHTML = `<div class="empty big">${icon.lock}<b>Acesso restrito</b><span>O painel é só para contas administradoras.</span></div>`;
    return;
  }
  root.innerHTML = `
    <section class="adm">
      <header class="adm-head">
        <div>
          <p class="adm-kicker">${icon.shield} Administração</p>
          <h1>Painel do administrador</h1>
        </div>
        <button class="btn ghost sm" data-adm-atualizar aria-label="Atualizar">${icon.reset}<span>Atualizar</span></button>
      </header>
      <div class="seg adm-abas" role="tablist">
        <button data-aba="geral" role="tab">Visão geral</button>
        <button data-aba="contas" role="tab">Contas</button>
        <button data-aba="atividade" role="tab">Atividade</button>
      </div>
      <div class="adm-corpo"></div>
      <p class="adm-lgpd">${icon.lock}<span>Dados pessoais (e-mail, IP, aparelho e histórico) só para suporte, segurança e moderação (LGPD). Os registros são apagados depois de 190 dias.</span></p>
    </section>`;
  const corpo = root.querySelector('.adm-corpo');
  let gen = 0;          // descarta respostas de uma aba que já foi trocada

  const abrirAba = aba => {
    ui.aba = aba;
    root.querySelectorAll('[data-aba]').forEach(b => { const on = b.dataset.aba === aba; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const g = ++gen;
    const vivo = () => g === gen && root.isConnected;
    ({ geral: abaGeral, contas: abaContas, atividade: abaAtividade })[aba](corpo, vivo, abrirAba);
  };
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-aba]');
    if (a) { sfx.tap(); abrirAba(a.dataset.aba); return; }
    if (e.target.closest('[data-adm-atualizar]') || e.target.closest('[data-adm-tentar]')) { sfx.tap(); abrirAba(ui.aba); return; }
    const c = e.target.closest('[data-conta]');
    if (c) { sfx.tap(); abrirFicha(c.dataset.conta, () => abrirAba(ui.aba)); }
  });
  abrirAba(ui.aba);

  // visão geral se atualiza sozinha a cada 30 s enquanto estiver aberta e visível
  const timer = setInterval(() => {
    if (!root.isConnected) return clearInterval(timer);
    if (ui.aba === 'geral' && document.visibilityState === 'visible' && !document.querySelector('.adm-sheet')) abrirAba('geral');
  }, 30000);
}

// ---------------- visão geral ----------------
const kpi = (rotulo, valor, nota = '', alvo = '') => `
  <${alvo ? `button ${alvo}` : 'div'} class="adm-kpi">
    <span>${rotulo}</span><b>${valor}</b>${nota ? `<small>${nota}</small>` : ''}
  </${alvo ? 'button' : 'div'}>`;

function grafico(dias) {
  const max = Math.max(1, ...dias.map(d => +d.contas || 0));
  const hoje = dias[dias.length - 1];
  return `
    <div class="adm-graf" role="img" aria-label="Contas ativas por dia nos últimos 14 dias; hoje ${n(hoje?.contas)}.">
      <span class="adm-graf-max">${n(max)}</span>
      <div class="adm-barras">${dias.map((d, i) => `
        <div class="adm-barra ${i < 3 ? 'esq' : i > dias.length - 4 ? 'dir' : ''}" tabindex="0"
             data-tip="${dia(d.dia)}: ${plural(+d.contas, 'conta ativa', 'contas ativas')} · ${plural(+d.cadastros, 'cadastro', 'cadastros')}">
          <i style="height:${Math.max(+d.contas ? 3 : 0, (+d.contas / max) * 100).toFixed(1)}%"></i>
        </div>`).join('')}
      </div>
      <div class="adm-eixo"><span>${dia(dias[0]?.dia)}</span><span>${dia(dias[7]?.dia)}</span><span>hoje · ${n(hoje?.contas)}</span></div>
    </div>
    <details class="adm-tabela">
      <summary>Ver em tabela</summary>
      <table><thead><tr><th>Dia</th><th>Contas ativas</th><th>Cadastros</th></tr></thead>
      <tbody>${dias.slice().reverse().map(d => `<tr><td>${dia(d.dia)}</td><td>${n(d.contas)}</td><td>${n(d.cadastros)}</td></tr>`).join('')}</tbody></table>
    </details>`;
}

/** Modo da aplicação: normal ou beta tester, trocado com um clique (e um segundo toque para confirmar). */
function cartaoModo(r) {
  const c = r.modo || { modo: 'normal' }, beta = c.modo === 'beta';
  return `
    <section class="adm-card adm-modo ${beta ? 'beta' : ''}">
      <div class="adm-card-h">
        <h3>Modo da aplicação</h3>
        ${c.desde ? `<small>${beta ? 'beta tester' : 'normal'} desde ${dt(c.desde)}${c.por_nome ? ` · por ${esc(c.por_nome)}` : ''}</small>` : ''}
      </div>
      <div class="adm-modo-linha">
        <div class="seg adm-modo-seg" role="radiogroup" aria-label="Modo da aplicação">
          <button data-modo="normal" class="${beta ? '' : 'on'}" role="radio" aria-checked="${!beta}">Normal</button>
          <button data-modo="beta" class="${beta ? 'on' : ''}" role="radio" aria-checked="${beta}">Beta tester</button>
        </div>
        <button class="adm-link" data-ir-filtro="beta">${plural(+r.betas || 0, 'conta beta tester', 'contas beta tester')}</button>
      </div>
      <p class="adm-modo-txt">${beta
        ? '<b>Beta tester ligado:</b> sem DOOMSDAY e Mascotes, sem compras com dinheiro e sem prêmios. Moedas das partidas em dobro e pacotes de moedas pela metade. Quem cria conta agora já nasce beta tester.'
        : '<b>Modo normal:</b> jogo completo, com todas as coleções, compras com dinheiro, prêmios e preços normais.'}</p>
      <p class="adm-mod-nota">Vale para todo mundo em até 30 segundos. Voltando ao normal, tudo volta como era; as cartas conseguidas só durante o beta não contam para os prêmios.</p>
    </section>`;
}

async function abaGeral(corpo, vivo, abrirAba) {
  if (!corpo.querySelector('.adm-kpis')) corpo.innerHTML = carregando;
  let r, ev;
  try { [r, ev] = await Promise.all([api('GET', '/admin/resumo'), api('GET', '/admin/eventos?limite=12')]); }
  catch (ex) { if (vivo()) corpo.innerHTML = falha(ex); return; }
  if (!vivo()) return;
  corpo.innerHTML = `
    ${cartaoModo(r)}
    <div class="adm-kpis">
      ${kpi('Online agora', `<i class="adm-dot"></i>${n(r.online)}`, 'nos últimos 45 s', 'data-ir-filtro="online"')}
      ${kpi('Ativas em 24 h', n(r.ativos24h), `${n(r.ativos7d)} em 7 dias`)}
      ${kpi('Contas', n(r.contas), `+${n(r.novas24h)} em 24 h · +${n(r.novas7d)} em 7 dias`, 'data-ir-filtro="todas"')}
      ${kpi('Entradas em 24 h', n(r.logins24h), `${plural(+r.falhas24h, 'falha ou bloqueio', 'falhas ou bloqueios')}`, 'data-ir-grupo="acessos"')}
      ${kpi('Pacotes em 24 h', n(r.pacotes24h), 'abertos', 'data-ir-grupo="pacotes"')}
      ${kpi('Vendas hoje', reais(r.vendasHoje), `${reais(r.vendas30d)} em 30 dias`, 'data-ir-grupo="compras"')}
      ${kpi('Suspensas', n(r.suspensas), 'contas', 'data-ir-filtro="suspenso"')}
      ${kpi('Banidas', n(r.banidas), 'contas', 'data-ir-filtro="banido"')}
    </div>
    <section class="adm-card">
      <div class="adm-card-h"><h3>Contas ativas por dia</h3><small>últimos 14 dias · passe o dedo ou o mouse nas barras</small></div>
      ${grafico(r.dias || [])}
    </section>
    <section class="adm-card">
      <div class="adm-card-h"><h3>Atividade recente</h3><button class="adm-link" data-aba="atividade">Ver tudo</button></div>
      ${feed(ev)}
    </section>
    <p class="adm-atualizado">Atualizado às ${new Date(r.agora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · atualiza sozinho a cada 30 s</p>`;
  corpo.querySelectorAll('[data-ir-filtro]').forEach(b => b.addEventListener('click', () => { sfx.tap(); ui.filtro = b.dataset.irFiltro; ui.busca = ''; abrirAba('contas'); }));
  corpo.querySelectorAll('[data-ir-grupo]').forEach(b => b.addEventListener('click', () => { sfx.tap(); ui.grupo = b.dataset.irGrupo; abrirAba('atividade'); }));
  corpo.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', async () => {
    if (b.classList.contains('on') || b.disabled) return;
    const modo = b.dataset.modo;
    if (!confirmarDuasVezes(b, modo === 'beta' ? 'Toque de novo: ligar o beta' : 'Toque de novo: voltar ao normal')) return;
    b.disabled = true;
    try {
      await api('POST', '/admin/modo', { modo });
      toast(modo === 'beta' ? 'Modo beta tester ligado para todo mundo.' : 'De volta ao modo normal para todo mundo.', { tone: 'ok', ms: 3500 });
      if (vivo()) abrirAba('geral');
    } catch (ex) { toast(ex.message, { tone: 'warn', ms: 4000 }); b.disabled = false; }
  }));
}

// ---------------- contas ----------------
const FILTROS = [['todas', 'Todas'], ['online', 'Online'], ['beta', 'Beta testers'], ['suspenso', 'Suspensas'], ['banido', 'Banidas'], ['admin', 'Admins']];

function linhaConta(u) {
  return `
    <button class="adm-conta" data-conta="${esc(u.id)}">
      <span class="adm-av s-${esc(u.status)}">${inicial(u.nome)}${u.online ? '<i class="adm-on" title="online"></i>' : ''}</span>
      <span class="adm-conta-main">
        <b>${esc(u.nome)}</b>
        <small>${esc(u.email)}</small>
      </span>
      <span class="adm-conta-lado">
        <span>${pillAdm(u)}${pillBeta(u)}${u.status !== 'ativo' ? pillSit(u) : ''}</span>
        <small>${u.online ? 'online agora' : `visto ${rel(u.visto_em)}`} · ${plural(+u.cartas, 'carta', 'cartas')}</small>
      </span>
    </button>`;
}

function abaContas(corpo, vivo) {
  corpo.innerHTML = `
    <div class="adm-ferr">
      <label class="adm-busca">${icon.search}<input type="search" placeholder="Buscar por nome, e-mail ou id" value="${esc(ui.busca)}" aria-label="Buscar contas" enterkeyhint="search"></label>
      <select class="adm-ordem" aria-label="Ordenar">
        <option value="recentes">Vistas por último</option>
        <option value="novas">Mais novas</option>
        <option value="nome">Nome (A–Z)</option>
      </select>
    </div>
    <div class="adm-chips" role="group" aria-label="Filtrar contas">${FILTROS.map(([k, l]) => `<button data-filtro="${k}" class="${ui.filtro === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="adm-total"></p>
    <div class="adm-contas">${carregando}</div>
    <button class="btn ghost wide adm-mais" hidden>Carregar mais</button>`;
  const lista = corpo.querySelector('.adm-contas'), mais = corpo.querySelector('.adm-mais'), total = corpo.querySelector('.adm-total');
  corpo.querySelector('.adm-ordem').value = ui.ordem;
  let offset = 0, pedido = 0;

  const carregar = async (reset = true) => {
    const meu = ++pedido;
    if (reset) { offset = 0; lista.innerHTML = carregando; }
    mais.disabled = true;
    const q = new URLSearchParams({ busca: ui.busca, filtro: ui.filtro, ordem: ui.ordem, offset: String(offset), limite: '40' });
    let r;
    try { r = await api('GET', `/admin/usuarios?${q}`); }
    catch (ex) { if (vivo() && meu === pedido) lista.innerHTML = falha(ex); return; }
    if (!vivo() || meu !== pedido) return;
    const html = r.itens.map(linhaConta).join('');
    if (reset) lista.innerHTML = html || '<p class="adm-vazio">Nenhuma conta encontrada.</p>';
    else lista.insertAdjacentHTML('beforeend', html);
    offset += r.itens.length;
    total.textContent = `${plural(+r.total, 'conta', 'contas')}${ui.busca ? ` para “${ui.busca}”` : ''}`;
    mais.hidden = offset >= r.total; mais.disabled = false;
  };
  let t = 0;
  corpo.querySelector('input').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { ui.busca = e.target.value.trim(); carregar(); }, 300); });
  corpo.querySelector('.adm-ordem').addEventListener('change', e => { ui.ordem = e.target.value; carregar(); });
  corpo.querySelectorAll('[data-filtro]').forEach(b => b.addEventListener('click', () => {
    sfx.tap(); ui.filtro = b.dataset.filtro;
    corpo.querySelectorAll('[data-filtro]').forEach(x => x.classList.toggle('on', x === b));
    carregar();
  }));
  mais.addEventListener('click', () => carregar(false));
  carregar();
}

// ---------------- atividade ----------------
const GRUPOS = [['todos', 'Tudo'], ['acessos', 'Acessos'], ['pacotes', 'Pacotes e moedas'], ['compras', 'Compras'], ['social', 'Trocas e partidas'], ['premios', 'Prêmios'], ['moderacao', 'Moderação'], ['debug', 'Debug']];

function abaAtividade(corpo, vivo) {
  corpo.innerHTML = `
    <div class="adm-chips" role="group" aria-label="Filtrar atividade">${GRUPOS.map(([k, l]) => `<button data-grupo="${k}" class="${ui.grupo === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <section class="adm-card adm-ativ">${carregando}</section>
    <button class="btn ghost wide adm-mais" hidden>Carregar mais</button>`;
  const caixa = corpo.querySelector('.adm-ativ'), mais = corpo.querySelector('.adm-mais');
  let antes = null, pedido = 0;
  const carregar = async (reset = true) => {
    const meu = ++pedido;
    if (reset) { antes = null; caixa.innerHTML = carregando; }
    mais.disabled = true;
    const q = new URLSearchParams({ grupo: ui.grupo, limite: '60', ...(antes ? { antes: String(antes) } : {}) });
    let ev;
    try { ev = await api('GET', `/admin/eventos?${q}`); }
    catch (ex) { if (vivo() && meu === pedido) caixa.innerHTML = falha(ex); return; }
    if (!vivo() || meu !== pedido) return;
    if (reset) caixa.innerHTML = feed(ev);
    else if (ev.length) caixa.querySelector('.adm-feed')?.insertAdjacentHTML('beforeend', feed(ev).replace(/^<ol class="adm-feed">|<\/ol>$/g, ''));
    if (ev.length) antes = ev[ev.length - 1].id;
    mais.hidden = ev.length < 60; mais.disabled = false;
  };
  corpo.querySelectorAll('[data-grupo]').forEach(b => b.addEventListener('click', () => {
    sfx.tap(); ui.grupo = b.dataset.grupo;
    corpo.querySelectorAll('[data-grupo]').forEach(x => x.classList.toggle('on', x === b));
    carregar();
  }));
  mais.addEventListener('click', () => carregar(false));
  carregar();
}

// ============================================================
//  FICHA DA CONTA (com moderação e estorno)
// ============================================================
const DIAS = [1, 3, 7, 15, 30, 90, 365];

/** Botão que pede um segundo toque para confirmar (ações que mexem na conta de alguém). */
function confirmarDuasVezes(btn, texto) {
  if (btn.dataset.armado) return true;
  const original = btn.innerHTML;
  btn.dataset.armado = '1'; btn.textContent = texto; btn.classList.add('armado');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armado; btn.innerHTML = original; btn.classList.remove('armado'); } }, 4000);
  return false;
}

function abrirFicha(id, aoMudar) {
  document.querySelectorAll('.adm-sheet').forEach(n => n.remove());
  const s = sheet(`<div class="adm-ficha">${carregando}</div>`, { cls: 'adm-sheet' });
  const box = s.node.querySelector('.adm-ficha');
  const eu = onlineMe()?.id;

  const desenhar = async () => {
    let f;
    try { f = await api('GET', `/admin/usuarios/${id}`); }
    catch (ex) { box.innerHTML = `<p class="adm-vazio">${esc(ex.message)}</p>`; return; }
    const u = f.usuario, p = f.perfil;
    const podeModerar = !u.admin && u.id !== eu;
    box.innerHTML = `
      <header class="adm-f-head">
        <span class="adm-av big s-${esc(u.status)}">${inicial(u.nome)}${u.online ? '<i class="adm-on"></i>' : ''}</span>
        <div>
          <h2>${esc(u.nome)}</h2>
          <p class="adm-f-email">${esc(u.email)}</p>
          <p class="adm-f-tags">${pillSit(u)}${pillAdm(u)}${pillBeta(u)}<span>${u.online ? 'online agora' : `visto ${rel(u.visto_em)}`}</span></p>
        </div>
      </header>
      ${u.status !== 'ativo' ? `
        <div class="adm-aviso s-${esc(u.status)}">
          <b>${u.status === 'banido' ? 'Conta banida' : `Suspensa até ${dt(u.ate)}`}</b>
          ${u.motivo ? `<span>Motivo: ${esc(u.motivo)}</span>` : ''}
          <small>Aplicado por ${esc(u.status_por || '?')} em ${dt(u.status_em)}</small>
        </div>` : ''}
      <dl class="adm-fatos">
        <div><dt>Conta criada</dt><dd>${dt(u.criado_em)}</dd></div>
        <div><dt>Último login</dt><dd>${dt(u.ultimo_login)}</dd></div>
        <div><dt>Visto por último</dt><dd>${dt(u.visto_em)}</dd></div>
        <div><dt>Maior de idade</dt><dd>${u.maior ? 'Declarou 18+' : 'Não confirmou'}</dd></div>
        <div><dt>Aceite dos termos</dt><dd>${dt(u.aceite_termos)}</dd></div>
        <div><dt>ID</dt><dd><button class="adm-link adm-id" data-copiar="${esc(u.id)}" title="Copiar">${esc(u.id.slice(0, 8))}…</button></dd></div>
      </dl>

      <h3 class="adm-h3">Inventário</h3>
      <div class="adm-inv">
        <div><b>${n(p.moedas)}</b><span>moedas</span></div>
        <div><b>${n(p.premium)}</b><span>premium</span></div>
        <div><b>${n(p.basico)}</b><span>básicos</span></div>
        <div><b>${n(p.lendario)}</b><span>lendários</span></div>
        <div><b>${n(p.cartas)}</b><span>cartas diferentes</span></div>
        <div><b>${n(p.abertos)}</b><span>pacotes abertos</span></div>
        <div><b>${n(p.resgates)}</b><span>prêmios</span></div>
        <div><b>${n(p.trofeusOnline)}</b><span>torneios online</span></div>
      </div>
      ${p.clube ? `<p class="adm-f-clube">${icon.stadium} Clube: <b>${esc(p.clube)}</b></p>` : ''}

      <h3 class="adm-h3">Beta tester</h3>
      <div class="adm-beta">
        <p>${u.beta ? `Beta tester desde ${dt(u.beta_em)}.` : 'Esta conta não é beta tester.'}<small>As contas beta tester ficam marcadas para benefícios futuros.</small></p>
        <button class="btn sm ${u.beta ? 'ghost' : 'primary'}" data-beta="${u.beta ? '0' : '1'}">${u.beta ? 'Tirar a marca' : `${icon.sparkle}Marcar como beta tester`}</button>
      </div>

      <h3 class="adm-h3">Moderação</h3>
      ${podeModerar ? `
        <div class="adm-mod">
          <label class="adm-campo"><span>Motivo <small>(obrigatório para suspender ou banir; fica registrado e aparece para a conta)</small></span>
            <textarea maxlength="300" rows="2" placeholder="Ex.: nome de clube ofensivo, fraude em trocas, várias contas para farmar moedas…"></textarea></label>
          <div class="adm-mod-acoes">
            <label class="adm-dias"><span>Suspender por</span>
              <select>${DIAS.map(d => `<option value="${d}" ${d === 7 ? 'selected' : ''}>${d} dia${d > 1 ? 's' : ''}</option>`).join('')}</select></label>
            <button class="btn sm adm-b-susp" data-sit="suspenso">${icon.clock}Suspender</button>
            ${u.status !== 'banido' ? `<button class="btn sm adm-b-ban" data-sit="banido">${icon.lock}Banir</button>` : ''}
            ${u.status !== 'ativo' ? `<button class="btn sm primary" data-sit="ativo">${icon.check}Reativar</button>` : ''}
          </div>
          <p class="adm-mod-nota">A conta é desconectada em até 30 segundos e não consegue entrar enquanto estiver suspensa ou banida. A suspensão termina sozinha na data marcada.</p>
        </div>` : `<p class="adm-vazio">${u.admin ? 'Contas administradoras não podem ser suspensas nem banidas.' : 'Esta é a sua conta.'}</p>`}

      <h3 class="adm-h3">Compras <small>${f.pedidos.length ? `últimas ${f.pedidos.length}` : ''}</small></h3>
      ${f.pedidos.length ? `<ul class="adm-pedidos">${f.pedidos.map(o => `
        <li>
          <div><b>${esc(o.descricao)}</b><small>${dt(o.criado_em)}${o.metodo ? ` · ${esc(o.metodo)}` : ''} · ${esc(o.status)}</small></div>
          <span class="adm-valor">${reais(o.valor)}</span>
          ${['pago', 'creditado'].includes(o.status) ? `<button class="btn ghost sm" data-estornar="${esc(o.id)}">Estornar</button>` : ''}
        </li>`).join('')}</ul>
        <p class="adm-mod-nota">Estornar aqui só marca o pedido e tira da conta os pacotes ainda não abertos: devolva o dinheiro antes, no app da InfinitePay.</p>`
        : '<p class="adm-vazio">Nenhuma compra.</p>'}

      <h3 class="adm-h3">IPs dos acessos <small>30 dias</small></h3>
      ${f.ips.length ? `<ul class="adm-ips">${f.ips.map(i => `<li><code>${esc(i.ip)}</code><small>${plural(+i.vezes, 'acesso', 'acessos')} · último ${rel(i.ultimo)}</small></li>`).join('')}</ul>` : '<p class="adm-vazio">Sem acessos registrados.</p>'}
      ${f.mesmoIp.length ? `
        <div class="adm-mesmo-ip">
          <b>${icon.user} Outras contas que usaram os mesmos IPs</b>
          <p>${f.mesmoIp.map(o => `<button class="adm-link" data-ficha="${esc(o.id)}">${esc(o.nome)}</button>${o.status !== 'ativo' ? ` ${pillSit(o)}` : ''}`).join(' · ')}</p>
          <small>Pode ser a mesma pessoa ou só a mesma rede (casa, trabalho, operadora). Confira antes de agir.</small>
        </div>` : ''}

      <h3 class="adm-h3">Histórico <small>últimos ${f.eventos.length} registros</small></h3>
      ${feed(f.eventos, { comConta: false })}`;
  };

  s.node.addEventListener('click', async e => {
    const cp = e.target.closest('[data-copiar]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.copiar); toast('ID copiado'); } catch { toast(cp.dataset.copiar); } return; }
    const outra = e.target.closest('[data-ficha]');
    if (outra) { sfx.tap(); id = outra.dataset.ficha; box.innerHTML = carregando; s.node.querySelector('.sheet')?.scrollTo?.(0, 0); desenhar(); return; }
    const bt = e.target.closest('[data-beta]');
    if (bt) {
      const beta = bt.dataset.beta === '1';
      if (!beta && !confirmarDuasVezes(bt, 'Toque de novo para tirar')) return;
      bt.disabled = true;
      try {
        await api('POST', `/admin/usuarios/${id}/beta`, { beta });
        toast(beta ? 'Conta marcada como beta tester.' : 'Marca de beta tester retirada.', { tone: 'ok' });
        await desenhar(); aoMudar?.();
      } catch (ex) { toast(ex.message, { tone: 'warn', ms: 4000 }); bt.disabled = false; }
      return;
    }
    const sit = e.target.closest('[data-sit]');
    if (sit) {
      const status = sit.dataset.sit;
      const motivo = box.querySelector('.adm-mod textarea')?.value.trim() || '';
      const dias = +box.querySelector('.adm-dias select')?.value || 7;
      if (status !== 'ativo' && !motivo) { toast('Escreva o motivo antes.', { tone: 'warn' }); box.querySelector('.adm-mod textarea')?.focus(); return; }
      const pergunta = status === 'banido' ? 'Toque de novo para banir' : status === 'suspenso' ? `Toque de novo: suspender ${dias} dia${dias > 1 ? 's' : ''}` : 'Toque de novo para reativar';
      if (!confirmarDuasVezes(sit, pergunta)) return;
      sit.disabled = true;
      try {
        await api('POST', `/admin/usuarios/${id}/situacao`, { status, motivo, dias });
        toast(status === 'banido' ? 'Conta banida.' : status === 'suspenso' ? `Conta suspensa por ${dias} dia${dias > 1 ? 's' : ''}.` : 'Conta reativada.', { tone: 'ok' });
        await desenhar(); aoMudar?.();
      } catch (ex) { toast(ex.message, { tone: 'warn', ms: 4000 }); sit.disabled = false; }
      return;
    }
    const est = e.target.closest('[data-estornar]');
    if (est) {
      if (!confirmarDuasVezes(est, 'Confirmar estorno?')) return;
      est.disabled = true;
      try {
        const r = await api('POST', `/admin/pedidos/${est.dataset.estornar}/estornar`);
        const tirado = r.retirado ? Object.entries(r.retirado).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ') : '';
        toast(`Pedido estornado${tirado ? `: retirados ${tirado}` : ''}.`, { tone: 'ok', ms: 4000 });
        await desenhar(); aoMudar?.();
      } catch (ex) { toast(ex.message, { tone: 'warn', ms: 4000 }); est.disabled = false; }
    }
  });
  desenhar();
}
