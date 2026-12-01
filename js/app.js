// Ponto de entrada: intro, cadastro, roteamento por hash e barra de navegação.
import { state, save, onChange, freeAvailable, msToNextFree, readyPrizes, packCount, packCountFor, totalPacks } from './state.js';
import { PAID_ONLY_MSG } from './economy-core.js';
import { PACK_STYLE, COLLECTION_BY_ID } from './data.js';
import { homeView, albumView, cardsView, prizesView, shopView, authView, openProfile, cleanupView } from './views.js';
import { isOnline, isAdmin, resumeSession, refreshProfile, startPolling, onInbox, atualizarModo } from './net/online.js';
import { emBeta, colecaoNoModo, colecoesDoModo, moedasBoasVindas, MSG_BETA } from './modo.js';
import { onlineView, initMultiplayer, pendingCount } from './game/multiplayer.js';
import { startOpening } from './pack.js';
import { openDebug } from './debug.js';
import { clubView } from './game/club.js';
import { burst, sfx, haptic } from './fx.js';
import { icon, esc, el, toast, wait, fmtCountdown } from './ui.js';
import { initDesktop, isDesk } from './desktop.js';
import { ageGate, resumeCheckout } from './pagamento.js';

const ROUTES = {
  home:   { view: homeView,   label: 'Início',  icon: 'home' },
  album:  { view: albumView,  label: 'Álbum',   icon: 'album' },
  jogar:  { view: clubView,   label: 'Jogar',   icon: 'ball', center: true },
  prizes: { view: prizesView, label: 'Prêmios', icon: 'gift' },
  shop:   { view: shopView,   label: 'Loja',    icon: 'bag' },
  cards:  { view: cardsView,  label: 'Cartas',  icon: 'cards', hidden: true, tab: 'album' },
  online: { view: onlineView, label: 'Online',  icon: 'user',  hidden: true, tab: 'jogar' },
  admin:  { view: adminRoute, label: 'Admin',   icon: 'shield', hidden: true, tab: 'admin' },
};
// painel do administrador: módulo carregado só quando a tela abre (não pesa para quem joga)
function adminRoute(app) {
  const node = el('<div class="view admin adm-wrap"><p class="adm-carregando"><span class="spinner"></span> Carregando painel…</p></div>');
  import('./admin.js')
    .then(m => { if (node.isConnected) m.adminView(app, node); })
    .catch(() => { node.innerHTML = '<p class="empty">Não foi possível carregar o painel. Confira a internet e tente de novo.</p>'; });
  return node;
}
// ordem da navegação; no celular as rotas "hidden" não aparecem na barra (ficam dentro das telas),
// no computador todas viram itens da barra lateral (atalhos 1 a 7)
const NAV_NORMAL = ['home', 'album', 'cards', 'jogar', 'online', 'prizes', 'shop'];
// beta tester: sem Prêmios; no celular "Minhas cartas" ocupa a vaga (e o Jogar continua no meio)
const NAV_BETA = ['home', 'album', 'jogar', 'cards', 'online', 'shop'];
const NAV = [];
const navDoModo = () => { NAV.splice(0, NAV.length, ...(emBeta() ? NAV_BETA : NAV_NORMAL)); return NAV; };
navDoModo();
const naBarraDoCelular = k => !ROUTES[k].hidden || (emBeta() && k === 'cards');
const abaDe = r => (emBeta() && r === 'cards' ? 'cards' : ROUTES[r].tab || r);
const TITLES = { home: 'Início', album: 'Álbum', cards: 'Minhas cartas', jogar: 'Modo Clube', online: 'Online', prizes: 'Prêmios', shop: 'Loja', admin: 'Administração' };
const DESK_LABEL = { cards: 'Minhas cartas', jogar: 'Modo Clube' };

const $ = s => document.querySelector(s);
const viewEl = $('#view');
let route = 'home';

const app = {
  go(r) {
    if (!ROUTES[r]) r = 'home';
    if (location.hash !== `#/${r}`) location.hash = `#/${r}`;
    else render();
  },
  refresh: () => render(true),
  open(collectionId, type) {
    if (!colecaoNoModo(collectionId)) return toast(MSG_BETA.colecao);
    if (type === 'free' && !freeAvailable()) return toast('Pacote diário já aberto hoje. Volte amanhã!');
    if (type !== 'free' && packCount(type) <= 0) { toast(`Sem pacote ${PACK_STYLE[type].short.toLowerCase()} — troque moedas na Loja`); return app.go('shop'); }
    if (type === 'free' && COLLECTION_BY_ID[collectionId]?.premiumOnly) return toast('Esta coleção só sai em pacotes premium ou lendários');
    if (type !== 'free' && packCountFor(type, COLLECTION_BY_ID[collectionId]) <= 0) { toast(PAID_ONLY_MSG, { tone: 'warn', ms: 4500 }); return app.go('shop'); }
    startOpening(collectionId, type, {
      onDone(next) {
        render(true);
        if (!next) return;
        if (next.again) {
          const col = COLLECTION_BY_ID[next.collection], po = col?.premiumOnly;
          const t = freeAvailable() && !po ? 'free' : (next.type && packCountFor(next.type, col) > 0 ? next.type : ['premium', 'lendario', 'basico'].find(x => packCountFor(x, col) > 0 && !(po && x === 'basico')));
          if (t) setTimeout(() => app.open(next.collection, t), 250); else app.go('shop');
        } else app.go(next.route);
      },
    });
  },
  intro: () => playIntro(true),
  boot,
};

// ---------- render ----------
function render(keepScroll = false) {
  const r = (location.hash.match(/^#\/(\w+)/) || [])[1];
  route = ROUTES[r] && !(emBeta() && r === 'prizes') ? r : 'home';     // beta tester: sem a tela de prêmios
  document.body.classList.toggle('modo-beta', emBeta());
  const y = viewEl.scrollTop;
  cleanupView();
  const node = ROUTES[route].view(app);
  viewEl.replaceChildren(node);
  viewEl.scrollTop = keepScroll ? y : 0;
  if (!keepScroll) node.classList.add('enter');
  renderChrome();
}

function renderChrome() {
  const desk = isDesk();
  const activeTab = desk ? route : abaDe(route);
  navDoModo();
  const pend = isOnline() ? pendingCount() : 0;
  const free = freeAvailable();
  $('#tabbar').innerHTML = NAV.map((k, i) => {
    const r = ROUTES[k];
    return `
    <a href="#/${k}" class="tab ${k === activeTab ? 'on' : ''} ${r.center ? 'center' : ''} ${naBarraDoCelular(k) ? '' : 'x'}" aria-label="${r.label}" title="${desk ? `${DESK_LABEL[k] || r.label} · tecla ${i + 1}` : ''}">
      ${icon[r.icon]}<span>${desk ? DESK_LABEL[k] || r.label : r.label}</span>
      ${k === 'prizes' && readyPrizes().length ? '<i class="dot"></i>' : ''}
      ${k === 'home' && free ? '<i class="dot"></i>' : ''}
      ${k === 'online' && pend ? `<i class="badge">${pend}</i>` : ''}
    </a>`;
  }).join('') + `
    <div class="side-foot">
      <button class="sf-free ${free ? 'on' : ''}" data-side-free>
        ${icon.pack}<div><b>${free ? 'Pacote grátis liberado' : 'Próximo pacote grátis'}</b><span class="sf-time">${free ? 'Abrir agora' : fmtCountdown(msToNextFree())}</span></div>
      </button>
      <p class="sf-keys"><kbd>1</kbd>–<kbd>7</kbd> navegar · <kbd>Esc</kbd> fechar</p>
    </div>`;
  $('#chips').innerHTML = `
    <span class="desk-title">${TITLES[route]}</span>
    <button class="chip-stat" data-go="shop" data-coins aria-label="Moedas">${icon.coin}<b>${state.coins}</b></button>
    <button class="chip-stat premium" data-go="shop" aria-label="Pacotes">${icon.pack}<b>${totalPacks()}</b></button>
    ${isOnline() ? `<button class="chip-icon online" data-go="online" aria-label="Multiplayer">${icon.user}${pendingCount() ? `<i class="badge">${pendingCount()}</i>` : ''}</button>` : ''}
    ${isOnline() && isAdmin() ? `<button class="chip-icon chip-adm" data-go="admin" aria-label="Painel do administrador" title="Painel do administrador">${icon.shield}</button>` : ''}
    ${state.settings.debug ? `<button class="chip-icon" data-debug aria-label="Modo debug">${icon.bug}</button>` : ''}
    <button class="avatar" data-profile aria-label="Perfil">${esc((state.user?.name || '?')[0].toUpperCase())}</button>`;
}

// ---------- intro ----------
// toca no máximo uma vez por dia neste aparelho (antes rodava a cada abertura: ~4 s + um toque até entrar)
const INTRO_DIA = 'versatte-intro-dia';
const introHoje = () => { try { return localStorage.getItem(INTRO_DIA) === new Date().toDateString(); } catch { return false; } };
async function playIntro(force = false) {
  const intro = $('#intro');
  if (!force && (!state.settings.intro || introHoje())) return;
  try { localStorage.setItem(INTRO_DIA, new Date().toDateString()); } catch { /* sem armazenamento */ }
  intro.hidden = false;
  intro.className = 'intro';
  let skip = false;
  const skipBtn = intro.querySelector('.in-skip');
  const done = new Promise(res => {
    const end = () => { skip = true; res(); };
    skipBtn.onclick = end;
    intro.onclick = e => { if (intro.classList.contains('s3')) end(); else if (e.target === skipBtn) end(); };
  });
  const step = async (cls, ms) => { if (skip) return; intro.classList.add(cls); await Promise.race([wait(ms), done]); };
  await wait(50);
  await step('s1', 2600);         // Beyond Bits
  await step('s2', 900);          // transição
  if (!skip) {
    const r = intro.querySelector('.in-vs img').getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#FF8A1F', '#2E9BFF', '#fff'], count: 90, speed: 9, shape: 'star', size: 2.6 });
  }
  await step('s3', 600);          // Versatte + "toque para começar"
  await done;
  sfx.whoosh(); haptic(10);
  intro.classList.add('out');
  await wait(600);
  intro.hidden = true;
}

// ---------- boot ----------
const MODE_KEY = 'versatte-modo';
async function boot({ forceAuth = false } = {}) {
  cleanupView();
  atualizarModo();     // modo da aplicação (normal ou beta tester), sem esperar: a tela redesenha se mudar
  document.body.classList.remove('signed');
  // jogo para maiores de 18: aviso na primeira abertura deste aparelho
  await ageGate();
  const offline = !forceAuth && localStorage.getItem(MODE_KEY) === 'offline';
  const voltouDoPagamento = new URLSearchParams(location.search).has('order_nsu');

  // 1) conta online salva neste aparelho
  if (!forceAuth && resumeSession()) {
    enter();
    let perfilOk = false;
    try { await refreshProfile(); render(true); perfilOk = true; }
    catch (e) { toast('Servidor indisponível: mostrando sua coleção salva neste aparelho.', { tone: 'warn', ms: 4000 }); }
    startPolling(); initMultiplayer(app);
    if (perfilOk) resumeCheckout(app);          // volta do checkout da InfinitePay (ou compra que ficou pendente)
    if (state.settings.intro && !voltouDoPagamento) await playIntro();
    return;
  }
  // 2) modo offline (demonstração) já escolhido
  if (offline && state.user) { enter(); if (state.settings.intro) await playIntro(); return; }

  // 3) entrar / criar conta
  if (!forceAuth) await playIntro();
  $('#tabbar').innerHTML = ''; $('#chips').innerHTML = '';
  viewEl.replaceChildren(authView(mode => {
    if (mode === 'offline') {
      localStorage.setItem(MODE_KEY, 'offline');
      if (!state.user) { state.user = { name: 'Visitante', email: '', createdAt: Date.now() }; state.premiumPacks += 1; state.coins += moedasBoasVindas(); save(); }
    } else {
      localStorage.removeItem(MODE_KEY);
      startPolling(); initMultiplayer(app);
      setTimeout(() => resumeCheckout(app), 300);   // voltou do pagamento com a sessão expirada: confere depois de entrar
    }
    enter();
  }));
}
function enter() { document.body.classList.add('signed'); render(); }

// ---------- eventos globais ----------
addEventListener('hashchange', () => {
  document.querySelectorAll('#overlay-root .sheet-wrap').forEach(n => n.remove());
  sfx.tap(); render();
});
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g && g.closest('#chips')) { sfx.tap(); app.go(g.dataset.go); }
  if (e.target.closest('[data-profile]')) { sfx.tap(); openProfile(app); }
  if (e.target.closest('[data-debug]')) { sfx.tap(); openDebug(app); }
});
$('.brand').addEventListener('click', () => app.go('home'));
document.addEventListener('click', e => {
  if (!e.target.closest('[data-side-free]')) return;
  sfx.tap();
  const col = colecaoNoModo(state.lastCollection) ? state.lastCollection : colecoesDoModo()[0].id;
  if (freeAvailable() && !COLLECTION_BY_ID[col]?.premiumOnly) app.open(col, 'free');
  else app.go('home');
});
// contagem do próximo pacote grátis na barra lateral
setInterval(() => {
  const t = document.querySelector('.sf-time');
  if (!t || !state.user) return;
  if (freeAvailable() !== !!document.querySelector('.sf-free.on')) return renderChrome();
  if (!freeAvailable()) t.textContent = fmtCountdown(msToNextFree());
}, 1000);
// o administrador trocou o modo da aplicação (normal ⇄ beta tester): redesenha tudo
addEventListener('versatte:modo', e => {
  if (!document.body.classList.contains('signed')) return;
  document.querySelectorAll('#overlay-root .sheet-wrap').forEach(n => n.remove());
  render(true);
  if (route !== 'admin' && e.detail?.avisar) toast(emBeta() ? 'O Versatte Cards entrou no modo beta tester.' : 'O Versatte Cards voltou ao modo normal.', { ms: 3500 });
});
// trocou de celular para computador (ou o contrário): redesenha a navegação e a tela
addEventListener('versatte:layout', () => { if (document.body.classList.contains('signed')) render(true); });
initDesktop(app, NAV);

// ativa o modo debug pela URL (?debug=1) mesmo se estiver desligado
if (new URLSearchParams(location.search).has('debug')) { state.settings.debug = true; save(); }

onChange(() => { if (state.user) renderChrome(); });
onInbox(() => { if (state.user) renderChrome(); });
boot();
