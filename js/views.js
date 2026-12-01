// Telas do app. Cada view recebe `app` = { go(route, params), refresh(), open(collectionId, type) }.
import { COLLECTIONS, COLLECTION_BY_ID, CARD_BY_UID, RARITIES, RARITY_ORDER, PRIZES, SHOP, PACKS, UPCOMING, ALL_CARDS, POSITIONS, CREST_MORAL, PACK_TYPES, PACK_STYLE, COINS, MIN_AGE, FREE_BONUS } from './data.js';
import { ageOn, dayKeyBR, cpfValido } from './economy-core.js';
import { openCheckout, realPayments, fillOrders, markAdultDevice } from './pagamento.js';
import { state, save, progress, prizeProgress, ownedCount, freeAvailable, msToNextFree, prizeStatus, claimPrize, packCount, packCountFor, addPacks, totalPacks } from './state.js';
import { emBeta, colecaoNoModo, colecoesDoModo, cartaNoModo, precoMoedas, multMoedas, moedasBoasVindas } from './modo.js';
import { cardHTML, slotHTML, rarityTag, gem, abilityText, lazyCards } from './cards.js';
import { packHTML } from './pack.js';
import { packOdds } from './gacha.js';
import { attachTilt, sfx, haptic, confetti, enableGyro, centerOf, burst } from './fx.js';
import { exchangeE, claimE } from './net/economy.js';
import { isOnline, isAdmin, me as onlineMe, login, signup, logout, serverUp, takeBlockMessage } from './net/online.js';
import { icon, esc, el, sheet, overlay, toast, fmtMoney, fmtPct, fmtDate, fmtCountdown, wait } from './ui.js';
import { carNavHtml, bindCarNav, isDesk } from './desktop.js';

const ui = { album: { col: COLLECTIONS[0].id, filter: 'all', rarity: null }, cards: { mode: 'showcase', sort: 'rarity', col: 'all' } };
let cleanups = [];
export function cleanupView() { cleanups.forEach(fn => fn()); cleanups = []; }

// grade de cartas (álbum e "Minhas cartas"): montadas sob demanda, conforme a rolagem
const ownedSm = uid => cardHTML(CARD_BY_UID[uid], { size: 'sm', count: ownedCount(uid) });
const lazyGrid = node => { const lz = lazyCards(node, ownedSm, { root: document.getElementById('view') }); cleanups.push(lz.stop); };

// ============================================================
//  INÍCIO
// ============================================================
export function homeView(app) {
  const free = freeAvailable();
  const firstName = esc((state.user?.name || 'Colecionador').split(' ')[0]);
  const cols = colecoesDoModo();                  // beta tester: sem DOOMSDAY e Mascotes
  const startIdx = Math.max(0, cols.findIndex(c => c.id === state.lastCollection));
  const ready = PRIZES.filter(p => prizeStatus(p) === 'ready');   // beta tester: nenhum

  const node = el(`
  <section class="view home">
   <div class="hero">
    <div class="hero-top">
      <div class="hello">
        <span class="muted">Olá, ${firstName}</span>
        <h1>Abra seu <em>pacote</em></h1>
      </div>
      <div class="free-pill ${free ? 'on' : ''}">
        ${icon.clock}
        <span>${free ? 'Grátis hoje' : `<small>Grátis em</small> <b class="countdown">${fmtCountdown(msToNextFree())}</b>`}</span>
      </div>
    </div>

    <div class="pack-carousel" tabindex="0" aria-label="Escolha a coleção">
      ${cols.map(c => {
        const pr = progress(c.id);
        return `
        <div class="pack-slide" data-col="${c.id}" style="--glow:${c.theme.glow}">
          <div class="pack-wrap">${packHTML(c.id, c.premiumOnly || !free ? 'premium' : 'free')}</div>
          <div class="pack-meta">
            <h2>${esc(c.name)}${c.premiumOnly ? ` <span class="po-badge">${c.paidOnly ? 'só comprados' : 'só premium'}</span>` : ''}</h2>
            <p>${esc(c.tagline)}</p>
            <div class="mini-prog"><div class="bar"><i style="--to:${pr.pct}"></i></div><b>${pr.have}/${pr.total}</b></div>
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="dots">${cols.map((c, i) => `<i class="${i === startIdx ? 'on' : ''}"></i>`).join('')}</div>
    ${carNavHtml('pacote')}

    <div class="cta-row">
      <button class="btn primary big" data-act="free" ${free ? '' : 'disabled'}>
        ${free ? `${icon.pack} Abrir grátis` : `${icon.clock} <span class="countdown">${fmtCountdown(msToNextFree())}</span>`}
      </button>
      ${totalPacks() > 0
        ? `<button class="btn premium big" data-act="mypacks">${icon.pack} Meus pacotes <span class="pill">${totalPacks()}</span></button>`
        : `<button class="btn premium big" data-act="shop">${icon.coin} Trocar moedas</button>`}
    </div>
   </div>

   <div class="home-more">
    ${emBeta() ? `
      <div class="beta-note">
        <span class="beta-tag">Beta</span>
        <div><b>Você está no beta tester</b><span>Moedas das partidas em dobro e pacotes pela metade na Loja. Obrigado por testar!</span></div>
      </div>` : ''}
    <button class="club-banner" data-act="jogar">
      <span class="cb-ball">⚽</span>
      <div><b>Modo Clube</b><span>${state.club ? `${esc(state.club.name)} · Liga, Copa e Supercopa` : 'Monte seu time com suas cartas e dispute campeonatos'}</span></div>
      ${icon.arrow}
    </button>

    ${ready.length ? `
      <button class="prize-unlock first" data-act="prizes">
        ${icon.gift}<div><b>Você tem ${ready.length} prêmio(s) para resgatar</b><span>${ready.map(p => esc(p.title)).join(' · ')}</span></div>${icon.arrow}
      </button>` : ''}

    <div class="section-head"><h3>Suas coleções</h3><button class="link-btn" data-act="album">Ver álbum</button></div>
    <div class="col-list">
      ${cols.map(c => {
        const pr = progress(c.id);
        const next = PRIZES.find(p => p.collection === c.id && prizeStatus(p) === 'locked');
        const extra = emBeta() ? (pr.pct >= 1 ? ' · coleção completa!' : '') : next ? ` · próximo prêmio: ${esc(next.title)}` : ' · coleção completa!';
        return `
        <button class="col-row" data-col-open="${c.id}" style="--glow:${c.theme.glow};--c2:${c.theme.c2}">
          <div class="ring" style="--p:${pr.pct}"><span>${Math.round(pr.pct * 100)}%</span></div>
          <div class="col-row-txt">
            <b>${esc(c.name)}</b>
            <span>${pr.have} de ${pr.total} cartas${extra}</span>
          </div>
          ${icon.arrow}
        </button>`;
      }).join('')}
    </div>

    <div class="section-head"><h3>Próximos álbuns</h3></div>
    <div class="upcoming">
      ${UPCOMING.map(u => `<div class="up-tile">${icon.lock}<b>${esc(u.name)}</b><span>${esc(u.when)}</span></div>`).join('')}
    </div>
   </div>
  </section>`);

  // carrossel
  const car = node.querySelector('.pack-carousel');
  const dots = node.querySelectorAll('.dots i');
  let current = cols[startIdx].id;
  // só o pacote visível fica "vivo" (inclinação e animações). Antes os 8 pacotes animavam o tempo
  // todo, mesmo fora da tela, e a tela inicial ficava a ~10 quadros/s no celular.
  const slides = [...node.querySelectorAll('.pack-slide')];
  let liveIdx = -1, stopTilt = null;
  const liveSlide = i => {
    if (i === liveIdx) return;
    liveIdx = i; stopTilt && stopTilt();
    slides.forEach((s, j) => s.classList.toggle('on', j === i));
    const pack = slides[i]?.querySelector('.pack3d');
    stopTilt = pack ? attachTilt(pack, { max: 14, idle: false }) : null;   // inclina com toque/mouse/giroscópio; parado, só a flutuação em CSS
  };
  liveSlide(startIdx);
  cleanups.push(() => stopTilt && stopTilt());

  requestAnimationFrame(() => { car.scrollLeft = startIdx * car.clientWidth; });
  const ticker = setInterval(() => { if (node.isConnected) syncCurrent(); }, 400);
  cleanups.push(() => clearInterval(ticker));
  // a coleção atual é lida da posição do carrossel (não depende só do evento de rolagem)
  const syncCurrent = () => {
    const i = Math.max(0, Math.min(cols.length - 1, Math.round(car.scrollLeft / (car.clientWidth || 1))));
    dots.forEach((d, j) => d.classList.toggle('on', i === j));
    liveSlide(i);
    const id = cols[i].id;
    if (id !== current) { current = id; state.lastCollection = id; save(); syncCta(); }
    return current;
  };
  car.addEventListener('scroll', syncCurrent, { passive: true });
  bindCarNav(node, car);
  // bolinhas clicáveis (mouse)
  dots.forEach((d, i) => d.addEventListener('click', () => car.scrollTo({ left: i * car.clientWidth, behavior: 'smooth' })));
  const freeBtn = node.querySelector('[data-act="free"]');
  const freeHTML = freeBtn.innerHTML, freeDisabled = freeBtn.disabled;
  const syncCta = () => {
    const col = COLLECTION_BY_ID[current], po = col.premiumOnly;
    freeBtn.disabled = po || freeDisabled;
    freeBtn.innerHTML = po ? `${icon.lock} ${col.paidOnly ? 'Só pacotes comprados' : 'Só premium'}` : freeHTML;
  };
  syncCta();
  car.querySelectorAll('.pack-slide').forEach(s => s.addEventListener('click', () => {
    enableGyro();
    if (freeAvailable() && !COLLECTION_BY_ID[s.dataset.col].premiumOnly) app.open(s.dataset.col, 'free');
    else if (totalPacks() > 0) openMyPacks(app, s.dataset.col);
    else app.go('shop');
  }));

  node.addEventListener('click', e => {
    const b = e.target.closest('[data-act],[data-col-open]');
    if (!b) return;
    sfx.tap();
    const act = b.dataset.act;
    if (b.dataset.colOpen) { ui.album.col = b.dataset.colOpen; return app.go('album'); }
    if (act === 'free') app.open(syncCurrent(), 'free');
    else if (act === 'mypacks') openMyPacks(app, syncCurrent());
    else app.go(act);
  });

  // contagem regressiva
  const timer = setInterval(() => {
    if (freeAvailable() && !node.querySelector('.free-pill.on')) return app.refresh();
    node.querySelectorAll('.countdown').forEach(c => { if (!freeAvailable()) c.textContent = fmtCountdown(msToNextFree()); });
  }, 1000);
  cleanups.push(() => clearInterval(timer));
  return node;
}

// ============================================================
//  ÁLBUM (coleção completa, com o que falta)
// ============================================================
export function albumView(app) {
  const a = ui.album;
  if (!colecaoNoModo(a.col)) a.col = colecoesDoModo()[0].id;       // coleção fora do beta tester
  const col = COLLECTION_BY_ID[a.col];
  const pr = progress(col.id);
  let cards = col.cards;
  if (a.filter === 'have') cards = cards.filter(c => ownedCount(c.uid) > 0);
  if (a.filter === 'missing') cards = cards.filter(c => ownedCount(c.uid) === 0);
  if (a.rarity) cards = cards.filter(c => c.rarity === a.rarity);

  const node = el(`
  <section class="view album">
    <div class="tabs2">
      <a href="#/album" class="on">${icon.album} Coleção</a>
      <a href="#/cards" class="">${icon.cards} Minhas cartas</a>
    </div>
    <div class="col-chips">
      ${colecoesDoModo().map(c => `<button class="cchip ${c.id === a.col ? 'on' : ''}" data-col="${c.id}" style="--glow:${c.theme.glow}">${esc(c.short)}<small>${progress(c.id).have}/${c.cards.length}</small></button>`).join('')}
    </div>

    <div class="album-head" style="--glow:${col.theme.glow}">
      <div class="ring big" style="--p:${pr.pct}"><span><b>${pr.have}</b>/${pr.total}</span></div>
      <div>
        <h2>${esc(col.name)}</h2>
        <p class="muted">${esc(col.tagline)}</p>
        ${col.aviso ? `<p class="album-aviso">${icon.sparkle}<span>${esc(col.aviso)}</span></p>` : ''}
        <div class="rar-stats">
          ${RARITY_ORDER.slice().reverse().map(r => {
            const all = col.cards.filter(c => c.rarity === r);
            const have = all.filter(c => ownedCount(c.uid) > 0).length;
            return `<span class="rs r-${r}" style="--rc:${RARITIES[r].color}">${gem(r)}<b>${have}/${all.length}</b></span>`;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="filters">
      ${[['all', 'Todas'], ['have', 'Tenho'], ['missing', 'Faltam']].map(([k, l]) => `<button class="chip ${a.filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}
      <span class="sep"></span>
      ${RARITY_ORDER.slice().reverse().map(r => `<button class="chip rchip ${a.rarity === r ? 'on' : ''}" data-rar="${r}" style="--rc:${RARITIES[r].color}" aria-label="${RARITIES[r].label}">${gem(r)}</button>`).join('')}
    </div>

    <div class="album-grid">
      ${cards.length ? cards.map(c => ownedCount(c.uid) > 0
        ? `<button class="slot-owned" data-uid="${c.uid}" data-lazy="${c.uid}"></button>`
        : slotHTML(c)).join('')
        : `<div class="empty">${a.filter === 'missing' ? `${icon.check}<b>Nada faltando aqui!</b>` : `${icon.pack}<b>Nenhuma carta neste filtro.</b><span>Abra pacotes para preencher o álbum.</span>`}</div>`}
    </div>
  </section>`);

  node.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.col) { a.col = b.dataset.col; sfx.tap(); return app.refresh(); }
    if (b.dataset.filter) { a.filter = b.dataset.filter; sfx.tap(); return app.refresh(); }
    if (b.dataset.rar) { a.rarity = a.rarity === b.dataset.rar ? null : b.dataset.rar; sfx.tap(); return app.refresh(); }
    if (b.dataset.uid) { sfx.tap(); openDetail(b.dataset.uid); }
  });
  lazyGrid(node);
  return node;
}

// ============================================================
//  MINHAS CARTAS (vitrine)
// ============================================================
export function cardsView(app) {
  const u = ui.cards;
  if (u.col !== 'all' && !colecaoNoModo(u.col)) u.col = 'all';
  let list = ALL_CARDS.filter(c => ownedCount(c.uid) > 0 && cartaNoModo(c));   // beta tester: sem as coleções que ficaram de fora
  const totalCopies = list.reduce((s, c) => s + ownedCount(c.uid), 0), unicas = list.length;
  if (u.col !== 'all') list = list.filter(c => c.collection === u.col);
  const sorters = {
    rarity: (x, y) => RARITIES[y.rarity].order - RARITIES[x.rarity].order || x.number - y.number,
    recent: (x, y) => (state.owned[y.uid].last || 0) - (state.owned[x.uid].last || 0),
    dupes: (x, y) => ownedCount(y.uid) - ownedCount(x.uid),
  };
  list.sort(sorters[u.sort]);

  const node = el(`
  <section class="view mycards ${list.length && u.mode === 'showcase' ? 'fit' : ''}">
    <div class="tabs2">
      <a href="#/album" class="">${icon.album} Coleção</a>
      <a href="#/cards" class="on">${icon.cards} Minhas cartas</a>
    </div>
    <div class="vh">
      <h2>Minhas cartas</h2>
      <div class="seg small">
        <button class="${u.mode === 'showcase' ? 'on' : ''}" data-mode="showcase">Vitrine</button>
        <button class="${u.mode === 'grid' ? 'on' : ''}" data-mode="grid">Grade</button>
      </div>
    </div>
    <div class="stat-row">
      <div><b>${unicas}</b><span>únicas</span></div>
      <div><b>${totalCopies}</b><span>no total</span></div>
      <div><b>${totalCopies - unicas}</b><span>repetidas</span></div>
      <div><b>${state.coins}</b><span>moedas</span></div>
    </div>
    <div class="filters">
      ${[['all', 'Todas'], ...colecoesDoModo().map(c => [c.id, c.short])].map(([k, l]) => `<button class="chip ${u.col === k ? 'on' : ''}" data-col="${k}">${esc(l)}</button>`).join('')}
      <span class="sep"></span>
      ${[['rarity', 'Raridade'], ['recent', 'Recentes'], ['dupes', 'Repetidas']].map(([k, l]) => `<button class="chip ${u.sort === k ? 'on' : ''}" data-sort="${k}">${l}</button>`).join('')}
    </div>
    ${!list.length ? `
      <div class="empty big">${icon.cards}<b>Nenhuma carta por aqui ainda</b><span>Abra seu pacote diário para começar a coleção.</span>
      <button class="btn primary" data-go="home">Ir para pacotes</button></div>`
    : u.mode === 'showcase' ? `
      <div class="showcase">
        <div class="sc-spacer"></div>
        ${list.map(c => `<div class="sc-item" data-uid="${c.uid}" data-lazy="${c.uid}"></div>`).join('')}
        <div class="sc-spacer"></div>
      </div>
      ${carNavHtml('carta')}
      <div class="sc-caption"></div>`
    : `<div class="album-grid">${list.map(c => `<button class="slot-owned" data-uid="${c.uid}" data-lazy="${c.uid}"></button>`).join('')}</div>`}
  </section>`);

  node.addEventListener('click', e => {
    const b = e.target.closest('button, .sc-item');
    if (!b) return;
    if (b.dataset.mode) { u.mode = b.dataset.mode; sfx.tap(); return app.refresh(); }
    if (b.dataset.col) { u.col = b.dataset.col; sfx.tap(); return app.refresh(); }
    if (b.dataset.sort) { u.sort = b.dataset.sort; sfx.tap(); return app.refresh(); }
    if (b.dataset.go) return app.go(b.dataset.go);
    if (b.dataset.uid) {
      if (b.classList.contains('sc-item') && !b.classList.contains('center')) {
        b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        return;
      }
      sfx.tap(); openDetail(b.dataset.uid);
    }
  });

  // vitrine: a carta central ganha efeitos ao vivo
  const sc = node.querySelector('.showcase');
  if (sc) {
    const caption = node.querySelector('.sc-caption');
    const items = [...sc.querySelectorAll('.sc-item')];
    const lazy = lazyCards(sc, uid => cardHTML(CARD_BY_UID[uid], { size: 'lg', count: ownedCount(uid) }), { root: sc, axis: 'x', margin: 1200 });
    cleanups.push(lazy.stop);
    let stop = null, centerEl = null, step = 0, queued = false;
    const onResize = () => { step = 0; };
    addEventListener('resize', onResize);
    cleanups.push(() => removeEventListener('resize', onResize));
    // a carta central sai da posição da rolagem (passo fixo entre cartas) e só as vizinhas
    // são medidas — antes media todas as cartas a cada evento de rolagem
    const centerX = it => { const r = it.getBoundingClientRect(); return r.left + r.width / 2; };   // o scale da vitrine não move o centro
    const update = () => {
      queued = false;
      if (!items.length) return;
      if (!step) step = items.length > 1 ? centerX(items[1]) - centerX(items[0]) : 1;
      const mid = sc.getBoundingClientRect().left + sc.clientWidth / 2;
      const dist = i => Math.abs(centerX(items[i]) - mid);
      let i = Math.max(0, Math.min(items.length - 1, Math.round(sc.scrollLeft / (step || 1)))), d = dist(i);
      while (i > 0 && dist(i - 1) < d) d = dist(--i);
      while (i < items.length - 1 && dist(i + 1) < d) d = dist(++i);
      const best = items[i];
      if (best && best !== centerEl) {
        lazy.fill(best);
        centerEl && centerEl.classList.remove('center');
        centerEl && centerEl.querySelector('.card')?.classList.remove('is-live');
        stop && stop();
        centerEl = best;
        best.classList.add('center');
        const card = best.querySelector('.card');
        card.classList.add('is-live');
        stop = attachTilt(card, { max: 14, idle: false });   // inclina com toque/mouse/giroscópio; parada, não gasta
        const c = CARD_BY_UID[best.dataset.uid];
        caption.innerHTML = `${rarityTag(c.rarity)}<b>${esc(c.name)}</b><span>${esc(COLLECTION_BY_ID[c.collection].name)} · #${String(c.number).padStart(2, '0')} · ×${ownedCount(c.uid)}</span><small>${isDesk() ? 'Clique na carta para ver detalhes · ← → para navegar' : 'Toque na carta para ver detalhes e curiosidades'}</small>`;
      }
    };
    sc.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    bindCarNav(node, sc, '.sc-item');
    requestAnimationFrame(update);
    cleanups.push(() => stop && stop());
  } else if (list.length) lazyGrid(node);
  return node;
}

// ============================================================
//  DETALHE DA CARTA
// ============================================================
export function openDetail(uid) {
  enableGyro();
  const c = CARD_BY_UID[uid];
  const R = RARITIES[c.rarity];
  const col = COLLECTION_BY_ID[c.collection];
  const have = ownedCount(uid) > 0;
  const t = c.teamData;

  const facts = {
    team: () => [['Nome oficial', c.full], ['Cidade', c.city], ['Fundação', c.founded], ['Estádio', c.stadium], ['Apelido', c.nickname], ['Edição', c.edition]],
    player: () => [['Nome completo', c.full], ['Clube', t.full], ['Posição', POSITIONS[c.pos].label], ['Período', c.era], ['Camisa', c.shirt ?? '—'], ['Versão', c.edition]],
    coach: () => [['Nome completo', c.full], ['Clube', t.full], ['Função', 'Técnico'], ['Nacionalidade', c.nat || '—'], ['Temporada', c.era], ['Versão', c.edition]],
    stadium: () => [['Nome oficial', c.full], ['Cidade', c.city], ['Inauguração', c.opened ?? '—'], ['Capacidade', `~${c.capacity.toLocaleString('pt-BR')}`], ['Apelido', c.nickname], ['Clube', t.name]],
    mascot: () => c.hero
      ? [['Personagem', c.character || c.name], ['Mascote', `${c.mascot || ''} · ${t.name}`], ['Papel', c.role], ['Habilidade', `${abilityText(c).label} +${c.power}`]]
      : [['Clube', t.name], ['Versão', c.edition], ['Habilidade', abilityText(c).label], ['Força', `+${c.power}`]],
  }[c.kind]();
  const gameBlock = () => {
    if (c.kind === 'player') {
      const rows = [['ATA', 'Finalização'], ['MEI', 'Criação'], ['DEF', 'Marcação'], ['GOL', 'Goleiro']];
      return `<div class="d-game"><div class="d-fact-h">${icon.play}<b>No Modo Clube</b><span class="d-ovr">${c.ovr} <small>${c.pos}</small></span></div>
        <div class="rbars">${rows.map(([k, l]) => `<div class="rb"><span>${l}</span><div class="bar"><i style="--to:${c.attrs[k] / 100}"></i></div><b>${c.attrs[k]}</b></div>`).join('')}</div>
        ${c.fictional ? '<p class="d-note">Atleta fictício da demonstração.</p>' : ''}</div>`;
    }
    const line = {
      team: `Como escudo do seu clube: <b>moral +${CREST_MORAL[c.rarity]}</b> em todos os setores e <b>química</b> com jogadores do ${esc(t.name)}.`,
      coach: `Técnico do ${esc(t.name)}: carta de coleção, ainda sem efeito no Modo Clube.`,
      stadium: `Como estádio do seu clube: <b>+${c.mando} de mando</b> em todos os setores nos jogos em casa.`,
      mascot: () => `Como mascote do seu clube: <b>${esc(abilityText(c).label)}</b> — ${esc(abilityText(c).desc)}.`,
    }[c.kind];
    return `<div class="d-game"><div class="d-fact-h">${icon.play}<b>No Modo Clube</b></div><p>${typeof line === 'function' ? line() : line}</p></div>`;
  };

  const odds = type => {
    const pool = col.cards.filter(x => x.rarity === c.rarity).length;
    const perCard = PACKS[type].slots.reduce((s, sl) => s + (sl[c.rarity] || 0), 0) / PACKS[type].slots.length;
    return perCard / pool;
  };

  const ov = overlay(`
    <button class="icon-btn ov-x" aria-label="Fechar">${icon.close}</button>
    <div class="detail" style="--rc:${R.color}">
      <div class="d-stage">
        ${have ? cardHTML(c, { size: 'lg', live: true }) : `<div class="d-locked">${slotHTML(c)}</div>`}
      </div>
      ${have ? `<p class="d-hint">${isDesk() ? 'Clique para virar · mova o mouse sobre a carta para ver o brilho' : 'Toque para virar · arraste ou incline o celular para ver o brilho'}</p>` : ''}
      <div class="d-info">
        <div class="d-title">
          ${rarityTag(c.rarity)}
          <h2>${esc(c.name)}</h2>
          <span class="muted">#${String(c.number).padStart(2, '0')} · ${esc(col.name)}</span>
        </div>
        ${have ? `
          <div class="d-high">${icon.trophy}<p>${esc(c.highlight)}</p></div>
          <div class="d-fact">
            <div class="d-fact-h">${icon.bulb}<b>Curiosidade</b></div>
            <p>${esc(c.fact)}</p>
          </div>
          ${gameBlock()}
          <dl class="d-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          <div class="d-own">${icon.cards}<span>Você tem <b>${ownedCount(uid)}</b> cópia(s) · obtida em ${fmtDate(state.owned[uid].first)}</span></div>
        ` : `
          <div class="d-lock">${icon.lock}<p>Encontre esta carta para desbloquear a ficha e a curiosidade.</p></div>
          <div class="d-odds">
            <div><span>Chance por carta · premium</span><b>${fmtPct(odds('premium'), 2)}</b></div>
            <div><span>Chance por carta · diário</span><b>${fmtPct(odds('free'), 2)}</b></div>
          </div>
        `}
      </div>
    </div>`, 'detail-ov');

  const card = ov.node.querySelector('.card');
  let stop = null;
  if (card) {
    stop = attachTilt(card, { max: 18 });
    card.addEventListener('click', () => { card.classList.toggle('flipped'); sfx.flip(); haptic(8); });
  }
  ov.node.querySelector('.ov-x').addEventListener('click', () => { sfx.tap(); stop && stop(); ov.close(); });
}

// ============================================================
//  PRÊMIOS
// ============================================================
export function prizesView(app) {
  const prizeRow = p => {
    const st = prizeStatus(p);
    const pr = p.collection ? prizeProgress(p.collection) : null;
    const need = pr ? Math.ceil(p.at * pr.total) - pr.have : null;
    const claim = state.claimed[p.id];
    return `
      <div class="prize ${st}" data-prize="${p.id}">
        <div class="pz-ico">${icon[p.icon]}</div>
        <div class="pz-txt">
          <b>${esc(p.title)}</b>
          <span>${esc(p.desc)}</span>
          ${st === 'claimed' ? `<code>${claim.code}</code>` : ''}
        </div>
        ${st === 'ready' ? `<button class="btn primary sm" data-claim="${p.id}">Resgatar</button>`
          : st === 'claimed' ? `<span class="pz-ok">${icon.check}Resgatado</span>`
          : `<span class="pz-need">${icon.lock}${pr ? `faltam ${need}` : (n => `falta${n > 1 ? 'm' : ''} ${n} coleç${n > 1 ? 'ões' : 'ão'}`)(COLLECTIONS.filter(c => prizeProgress(c.id).pct < 1).length)}</span>`}
      </div>`;
  };

  const node = el(`
  <section class="view prizes">
    <div class="vh"><h2>Prêmios</h2></div>
    <p class="muted lead">Complete as coleções e troque por brindes reais nas lojas Versatte.</p>
    ${COLLECTIONS.map(c => {
      const pr = prizeProgress(c.id), fora = progress(c.id).have - pr.have;
      const ps = PRIZES.filter(p => p.collection === c.id);
      return `
      <div class="pz-col" style="--glow:${c.theme.glow}">
        <div class="pz-head"><b>${esc(c.name)}</b><span>${pr.have}/${pr.total}</span></div>
        ${fora > 0 ? `<p class="pz-beta">${fora} carta${fora > 1 ? 's' : ''} conseguida${fora > 1 ? 's' : ''} no beta tester não conta${fora > 1 ? 'm' : ''} para os prêmios. Conseguindo de novo, passa${fora > 1 ? 'm' : ''} a contar.</p>` : ''}
        <div class="pz-track">
          <div class="bar"><i style="--to:${pr.pct}"></i></div>
          ${ps.map(p => `<span class="mk ${pr.pct >= p.at ? 'hit' : ''}" style="--at:${p.at}">${icon[p.icon]}</span>`).join('')}
        </div>
        ${ps.map(prizeRow).join('')}
      </div>`;
    }).join('')}
    <div class="pz-col master">
      <div class="pz-head"><b>Desafio Lendário</b><span>${COLLECTIONS.filter(c => prizeProgress(c.id).pct >= 1).length}/${COLLECTIONS.length} coleções</span></div>
      ${prizeRow(PRIZES.find(p => p.id === 'master'))}
    </div>
    <p class="fine">Protótipo: os códigos são fictícios. Na versão final, o resgate é validado no PDV/e-commerce da Versatte.</p>
  </section>`);

  node.addEventListener('click', async e => {
    const b = e.target.closest('[data-claim]');
    if (!b || b.disabled) return;
    const p = PRIZES.find(x => x.id === b.dataset.claim);
    // prêmio físico (conta online): 1 por CPF em cada coleção
    let cpf = null;
    if (p.physical && isOnline()) { cpf = await askCpf(p); if (!cpf) return; }
    b.disabled = true;
    let code;
    try { code = await claimE(p.id, cpf); } catch (err) { b.disabled = false; return toast(err.message, { tone: 'warn' }); }
    sfx.win(); haptic([30, 40, 60]);
    confetti(['#EA5B0C', '#1F5C99', '#FFC940', '#17130F']);   // tela clara: sem branco (sumiria no creme)
    const s = sheet(`
      <div class="claim">
        <div class="claim-ico">${icon[p.icon]}</div>
        <h2>${esc(p.title)}</h2>
        <p class="muted">${esc(p.desc)}</p>
        <div class="claim-code"><span>Seu código</span><code>${code}</code></div>
        <p class="fine">Apresente este código em uma loja Versatte ou use no site. Válido por 30 dias.</p>
        <button class="btn primary" data-close>Fechar</button>
      </div>`, { cls: 'center', onClose: () => app.refresh() });
    s.node.querySelector('code').addEventListener('click', () => {
      navigator.clipboard?.writeText(code).then(() => toast('Código copiado'), () => {});
    });
  });
  return node;
}

/**
 * Pede o CPF para resgatar um prêmio físico. Resolve com os 11 dígitos, ou null se a pessoa desistir.
 * O servidor guarda só um código derivado do CPF (HMAC), para garantir 1 prêmio físico por CPF em cada coleção.
 */
function askCpf(prize) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    const s = sheet(`
      <form class="cpf-form">
        <div class="claim-ico">${icon[prize.icon]}</div>
        <h2>${esc(prize.title)}</h2>
        <p class="muted">Prêmio físico: informe seu CPF para resgatar.</p>
        <label class="fld"><span>CPF</span><input name="cpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00"></label>
        <p class="au-err cpf-err" role="alert"></p>
        <p class="fine">Cada CPF resgata 1 prêmio físico por coleção. Não guardamos o número do CPF: só um código derivado dele, que não permite recuperá-lo. A entrega é combinada pela Versatte.</p>
        <button class="btn primary big wide" type="submit">Resgatar prêmio</button>
      </form>`, { cls: 'center', onClose: () => finish(null) });
    const form = s.node.querySelector('form');
    const input = form.cpf;
    input.addEventListener('input', () => {
      const d = input.value.replace(/\D/g, '').slice(0, 11);
      input.value = d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
    });
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      if (!cpfValido(input.value)) { form.querySelector('.cpf-err').textContent = 'CPF inválido. Confira os números.'; sfx.ooh(); return; }
      finish(input.value.replace(/\D/g, ''));
      s.close();
    });
    setTimeout(() => input.focus(), 350);
  });
}

// ============================================================
//  LOJA
// ============================================================
export function shopView(app) {
  const oddsF = packOdds('free'), oddsP = packOdds('premium');
  const node = el(`
  <section class="view shop">
    <div class="vh"><h2>Loja</h2><span class="pill">${icon.pack} ${totalPacks()} pacote(s)</span></div>

    <div class="wallet">
      <div class="wl-coin">${icon.coin}</div>
      <div class="wl-txt"><span>Suas moedas</span><b>${state.coins.toLocaleString('pt-BR')}</b></div>
      <button class="link-btn" data-earn>Como ganhar?</button>
    </div>

    <h3 class="shop-h">Trocar moedas por pacotes${emBeta() ? ' <span class="beta-tag">Beta: metade do preço</span>' : ''}</h3>
    <div class="coin-offers">
      ${SHOP.coinOffers.map(o => {
        const price = precoMoedas(o.type), can = state.coins >= price;
        return `
        <div class="co t-${o.type} ${can ? 'can' : ''}">
          <div class="co-pack"><i></i><i></i></div>
          <div class="co-txt">
            <b>Pacote ${PACK_STYLE[o.type].short.toLowerCase()}</b>
            <span>${o.desc}</span>
            ${can ? '' : `<div class="bar"><i style="--to:${Math.min(1, state.coins / price)}"></i></div><small>faltam ${price - state.coins} moedas</small>`}
          </div>
          <button class="btn ${can ? 'primary' : 'ghost'} sm co-btn" data-coinbuy="${o.type}" ${can ? '' : 'disabled'}>${icon.coin} ${price}${price !== o.price ? `<s class="co-de">${o.price}</s>` : ''}</button>
        </div>`;
      }).join('')}
    </div>

    ${emBeta() ? `
    <div class="beta-note">
      <span class="beta-tag">Beta</span>
      <div><b>Sem compras com dinheiro no beta tester</b><span>Ganhe moedas jogando no Modo Clube e online (em dobro no beta) e troque por pacotes aqui.</span></div>
    </div>` : `
    <h3 class="shop-h">Pacotes premium</h3>
    <p class="shop-pay">${realPayments()
      ? `${icon.lock} Pix ou cartão de crédito, pagos na <b>InfinitePay</b>`
      : `${icon.lock} Demonstração: pagamento simulado${isOnline() ? '' : ' (entre com uma conta online para comprar)'}`}</p>
    <div class="offers">
      ${SHOP.offers.map(o => `
        <button class="offer ${o.tag ? 'tagged' : ''}" data-buy="${o.id}">
          ${o.tag ? `<span class="o-tag">${o.tag}</span>` : ''}
          <div class="o-packs">${Array.from({ length: Math.min(3, o.packs) }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
          <b>${o.label}</b>
          ${o.bonus ? `<span class="o-bonus">+${o.bonus} de bônus</span>` : '<span class="o-bonus dim">&nbsp;</span>'}
          <span class="o-price">${fmtMoney(o.price)}</span>
        </button>`).join('')}
    </div>`}

    <div class="odds">
      <h3>Probabilidades</h3>
      <table>
        <thead><tr><th>Raridade</th><th>Diário<small>por carta</small></th><th>Premium<small>por carta</small></th><th>Premium<small>≥1 no pacote</small></th></tr></thead>
        <tbody>
          ${RARITY_ORDER.map((r, i) => `<tr><td>${rarityTag(r)}</td><td>${fmtPct(oddsF[i].perCard)}</td><td>${fmtPct(oddsP[i].perCard)}</td><td>${fmtPct(oddsP[i].atLeastOne)}</td></tr>`).join('')}
        </tbody>
      </table>
      <ul class="fine-list">
        ${colecaoNoModo(FREE_BONUS.collection) ? `
        <li><b>Diário:</b> ${PACKS.free.cards} cartas; ${Math.round(PACKS.free.dupBias * 100)}% de tendência a repetir cartas que você já tem; ${fmtPct(FREE_BONUS.chance, 0)} de chance de 1 das cartas ser da coleção ${esc(COLLECTION_BY_ID[FREE_BONUS.collection].name)} (que fora isso só sai em pacotes comprados na Loja).</li>
        <li><b>${esc(COLLECTION_BY_ID[FREE_BONUS.collection].name)}:</b> abre só com pacotes premium comprados com dinheiro; os pacotes ganhos (boas-vindas, troca de moedas e partidas) abrem as outras coleções e são usados primeiro nelas.</li>`
        : `<li><b>Diário:</b> ${PACKS.free.cards} cartas; ${Math.round(PACKS.free.dupBias * 100)}% de tendência a repetir cartas que você já tem.</li>`}
        <li><b>Básico:</b> ${PACKS.basico.cards} cartas; só ${Math.round(PACKS.basico.dupBias * 100)}% de tendência a repetir.</li>
        <li><b>Premium:</b> ${PACKS.premium.cards} cartas; ${Math.round(PACKS.premium.newBoost * 100)}% de tendência a trazer cartas que faltam.</li>
        <li><b>Lendário:</b> ${PACKS.lendario.cards} cartas; a 4ª é Muito rara (80%) ou Especial (20%).</li>
        <li><b>Garantia:</b> se ${PACKS.premium.pity.after - 1} pacotes premium seguidos vierem sem Especial, o ${PACKS.premium.pity.after}º traz uma com certeza.</li>
      </ul>
    </div>
    <div class="shop-orders" data-orders></div>
    <p class="age-note"><span class="badge-18" aria-hidden="true">${MIN_AGE}+</span><span>${emBeta()
      ? `Jogo só para maiores de ${MIN_AGE} anos. No beta tester nenhuma cobrança é feita.`
      : `Jogo e compras só para maiores de ${MIN_AGE} anos. ${realPayments()
        ? `Os pacotes entram na conta depois que a InfinitePay confirma o pagamento. Limite de ${fmtMoney(SHOP.limitPerDay)} por dia por conta.`
        : 'Nesta demonstração nenhuma cobrança é feita.'}`}</span></p>
  </section>`);
  if (!emBeta()) fillOrders(node.querySelector('[data-orders]'));

  node.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.buy) { sfx.tap(); openCheckout(SHOP.offers.find(o => o.id === b.dataset.buy), app); }
    if (b.hasAttribute('data-earn')) { sfx.tap(); openEarnInfo(); }
    if (b.dataset.coinbuy) {
      const o = SHOP.coinOffers.find(x => x.type === b.dataset.coinbuy), price = precoMoedas(o.type);
      if (state.coins < price || b.disabled) return;
      b.disabled = true;
      try { await exchangeE(o.type); } catch (err) { b.disabled = false; return toast(err.message, { tone: 'warn' }); }
      sfx.coin(); haptic([20, 30, 40]);
      const c = centerOf(b);
      burst(c.x, c.y, { colors: ['#FFC940', '#fff', '#FF8A1F'], count: 40, speed: 7, shape: 'star', size: 2.4 });
      const s2 = sheet(`
        <div class="claim">
          <div class="claim-ico ok">${icon.pack}</div>
          <h2>Pacote ${PACK_STYLE[o.type].short.toLowerCase()}!</h2>
          <p class="muted">Trocado por ${price} moedas. Escolha a coleção na tela inicial.</p>
          <button class="btn primary big" data-now>Abrir agora</button>
          <button class="link-btn" data-close>Depois</button>
        </div>`, { onClose: () => app.refresh() });
      s2.node.querySelector('[data-now]').addEventListener('click', () => {
        s2.close();
        const ultima = colecaoNoModo(state.lastCollection) ? state.lastCollection : colecoesDoModo()[0].id;
        const po = COLLECTION_BY_ID[ultima]?.premiumOnly && o.type === 'basico';
        app.open(po ? COLLECTIONS[0].id : ultima, o.type);
      });
    }
  });
  return node;
}

/** Como ganhar moedas. */
export function openEarnInfo() {
  const x = multMoedas();                          // beta tester: moedas das partidas em dobro
  sheet(`
    <div class="earn">
      <h2>Como ganhar moedas</h2>
      ${x > 1 ? `<p class="beta-note mini"><span class="beta-tag">Beta</span><span>Moedas das partidas e torneios em dobro (×${x}).</span></p>` : ''}
      <div class="earn-list">
        <div><span>⚽</span><b>Vitória no Modo Clube</b><em>+${COINS.win * x}</em></div>
        <div><span>🤝</span><b>Empate</b><em>+${COINS.draw * x}</em></div>
        <div><span>💪</span><b>Derrota (participação)</b><em>+${COINS.loss * x}</em></div>
        <div><span>🥅</span><b>Cada gol marcado</b><em>+${COINS.goal * x}</em></div>
        <div><span>🧤</span><b>Não sofrer gol</b><em>+${COINS.cleanSheet * x}</em></div>
        <div><span>🔥</span><b>A cada 3 vitórias seguidas</b><em>+${COINS.streak3 * x}</em></div>
        <div><span>🎁</span><b>A cada 5 vitórias seguidas</b><em>+1 básico</em></div>
        <div><span>🏆</span><b>Título da Liga</b><em>+${COINS.title * x} +1 premium</em></div>
        <div><span>🃏</span><b>Carta repetida</b><em>+5 a +100</em></div>
      </div>
      <p class="fine">Amistosos rendem metade. Moedas de partidas (contra o computador e online) somam no máximo ${(1500 * x).toLocaleString('pt-BR')} por dia. Troque as moedas por pacotes na Loja.</p>
    </div>`);
}

/** Escolher qual pacote do inventário abrir. */
export function openMyPacks(app, collectionId) {
  const col = COLLECTION_BY_ID[collectionId];
  const s = sheet(`
    <div class="mypacks">
      <h2>Meus pacotes</h2>
      <p class="muted">Abrir na coleção <b>${esc(col.name)}</b></p>
      <div class="mp-list">
        ${PACK_TYPES.map(t => {
          const n = packCountFor(t, col), ganhos = packCount(t) - n;
          const blocked = col.premiumOnly && t === 'basico';
          const sub = blocked ? 'não disponível nesta coleção'
            : col.paidOnly && ganhos > 0 ? `só os comprados abrem · ${ganhos} ganho${ganhos > 1 ? 's' : ''} não abre${ganhos > 1 ? 'm' : ''}`
            : PACK_STYLE[t].badge.split('· ')[1];
          return `
          <button class="mp t-${t}" data-open="${t}" ${n > 0 && !blocked ? '' : 'disabled'}>
            <div class="co-pack"><i></i><i></i></div>
            <div class="co-txt"><b>Pacote ${PACK_STYLE[t].short.toLowerCase()}</b><span>${sub}</span></div>
            <span class="mp-n">×${n}</span>
          </button>`;
        }).join('')}
      </div>
      ${col.paidOnly ? `<p class="fine">A ${esc(col.name)} só abre com pacotes comprados na Loja. Os ganhos (boas-vindas, moedas e partidas) abrem as outras coleções.</p>` : ''}
      <button class="btn ghost wide" data-shop>${col.paidOnly ? `${icon.bag} Comprar pacotes premium` : `${icon.coin} Trocar moedas por pacotes`}</button>
    </div>`);
  s.node.addEventListener('click', e => {
    const b = e.target.closest('[data-open],[data-shop]'); if (!b) return;
    s.close();
    if (b.hasAttribute('data-shop')) return app.go('shop');
    setTimeout(() => app.open(collectionId, b.dataset.open), 200);
  });
}

// ============================================================
//  ENTRAR / CRIAR CONTA (servidor) — ou jogar offline (demonstração)
// ============================================================
export function authView(onDone) {
  let mode = 'criar';
  const node = el(`
  <section class="signup auth">
    <img class="su-logo" src="assets/logo-versatte-320.webp" alt="Versatte">
    <h1 class="au-h1"></h1>
    <p class="muted au-lead"></p>
    <ul class="su-perks au-perks">
      <li>${icon.pack}<span><b>3 cartas grátis</b> todo dia</span></li>
      <li>${icon.swipe}<span><b>Troque cartas</b> e desafie amigos online</span></li>
      <li class="au-perk-premio">${icon.gift}<span><b>Camisas, canecas e cupons</b> ao completar coleções</span></li>
      <li class="au-perk-beta">${icon.coin}<span><b>Beta tester:</b> moedas em dobro e pacotes pela metade</span></li>
    </ul>
    <div class="seg au-tabs">
      <button data-tab="criar" class="on">Criar conta</button>
      <button data-tab="entrar">Entrar</button>
    </div>
    <form class="su-form" autocomplete="on" novalidate>
      <label class="au-nome"><span>Nome</span><input name="nome" maxlength="40" autocomplete="nickname" placeholder="Como quer ser chamado?"></label>
      <label><span>E-mail</span><input name="email" type="email" autocomplete="email" placeholder="voce@email.com"></label>
      <label><span>Senha</span><input name="senha" type="password" minlength="8" autocomplete="new-password" placeholder="Mínimo de 8 caracteres"></label>
      <label class="au-nasc"><span>Data de nascimento <small>(só para conferir a idade; não fica guardada)</small></span><input name="nasc" type="date" autocomplete="bday" max="${dayKeyBR()}" min="1900-01-01"></label>
      <p class="age-note au-18"><span class="badge-18" aria-hidden="true">${MIN_AGE}+</span><span class="au-18-txt"></span></p>
      <label class="check au-aceite"><input type="checkbox" name="aceite"><span>Li e aceito os <a href="#" data-terms>termos de uso e a política de privacidade</a>. Meus dados são usados só para a conta do jogo e para a segurança dela.</span></label>
      <p class="au-err" role="alert"></p>
      <button class="btn primary big au-go" type="submit">Criar conta e ganhar bônus</button>
    </form>
    <div class="au-off">
      <span class="au-srv"></span>
      <button class="link-btn" data-offline>Jogar offline (demonstração, sem conta)</button>
    </div>
  </section>`);
  const $ = q => node.querySelector(q);
  const form = $('form');
  const render = () => {
    const criar = mode === 'criar';
    $('.au-h1').innerHTML = criar ? 'Crie sua conta <em>grátis</em>' : 'Bem-vindo de <em>volta</em>';
    $('.au-lead').textContent = criar ? 'Sua coleção fica salva na nuvem: jogue em qualquer aparelho, troque cartas e desafie amigos.' : 'Entre para continuar sua coleção.';
    $('.au-nome').hidden = !criar; $('.au-aceite').hidden = !criar; $('.au-perks').hidden = !criar;
    $('.au-nasc').hidden = !criar; $('.au-18').hidden = !criar;
    // beta tester: sem prêmios nem compras com dinheiro
    $('.au-perk-premio').hidden = emBeta(); $('.au-perk-beta').hidden = !emBeta();
    $('.au-18-txt').textContent = emBeta() ? `Jogo para maiores de ${MIN_AGE} anos: tem pacotes de cartas sorteadas.` : `Jogo para maiores de ${MIN_AGE} anos: tem pacotes de cartas sorteadas que podem ser comprados com dinheiro.`;
    form.senha.autocomplete = criar ? 'new-password' : 'current-password';
    $('.au-go').textContent = criar ? 'Criar conta e ganhar bônus' : 'Entrar';
    node.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === mode));
    $('.au-err').textContent = '';
  };
  render();
  const bloqueio = takeBlockMessage();
  if (bloqueio) { mode = 'entrar'; render(); $('.au-err').textContent = bloqueio; }
  serverUp().then(up => {
    $('.au-srv').innerHTML = up ? '<i class="dot-ok"></i> Servidor online' : '<i class="dot-off"></i> Servidor indisponível no momento';
    if (!up) {
      $('.au-err').innerHTML = 'Não foi possível falar com o servidor. Confira a internet ou <a href="#" data-retry>tente de novo</a> — ou jogue offline enquanto isso.';
      $('[data-retry]').addEventListener('click', ev => { ev.preventDefault(); sfx.tap(); $('.au-err').textContent = ''; $('.au-srv').textContent = 'Verificando…'; serverUp().then(ok => { $('.au-srv').innerHTML = ok ? '<i class="dot-ok"></i> Servidor online' : '<i class="dot-off"></i> Servidor indisponível no momento'; if (!ok) $('.au-err').textContent = 'Ainda sem resposta do servidor. Tente outra rede (Wi-Fi/4G) ou jogue offline.'; }); });
    }
  });
  node.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) { mode = t.dataset.tab; sfx.tap(); render(); }
    if (e.target.closest('[data-offline]')) { sfx.tap(); onDone('offline'); }
    if (e.target.closest('[data-terms]')) { e.preventDefault(); openTerms(); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('.au-go');
    const f = { nome: form.nome.value.trim(), email: form.email.value.trim(), senha: form.senha.value, aceite: form.aceite.checked, nascimento: form.nasc.value };
    const err = msg => { $('.au-err').textContent = msg; sfx.ooh(); };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return err('Informe um e-mail válido.');
    if (f.senha.length < 8) return err('A senha precisa ter pelo menos 8 caracteres.');
    if (mode === 'criar' && f.nome.length < 2) return err('Informe seu nome.');
    if (mode === 'criar') {
      const idade = ageOn(f.nascimento);
      if (idade === null) return err('Informe sua data de nascimento.');
      if (idade < MIN_AGE) return err(`O Versatte Cards é só para maiores de ${MIN_AGE} anos.`);
    }
    if (mode === 'criar' && !f.aceite) return err('Para criar a conta, aceite os termos e a política de privacidade.');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Protegendo sua senha…';
    try {
      if (mode === 'criar') { await signup(f); markAdultDevice(); } else await login(f);
      sfx.win();
      onDone(mode);
      if (mode === 'criar') setTimeout(() => toast(`${icon.sparkle} Boas-vindas: 1 pacote premium + ${moedasBoasVindas()} moedas!`, { tone: 'ok', ms: 3500 }), 400);
    } catch (ex) {
      err(ex.message || 'Não foi possível concluir.');
      btn.disabled = false; render();
    }
  });
  return node;
}

function openTerms() {
  sheet(`
    <div class="terms">
      <h2>Termos e privacidade</h2>
      <p class="muted">Resumo do protótipo (o texto final deve ser revisado pelo jurídico/compliance da Versatte).</p>
      <ul>
        ${emBeta() ? '<li><b>Beta tester:</b> nesta fase de testes não há compras com dinheiro. As moedas e os pacotes do jogo não têm valor em dinheiro e não podem ser trocados por dinheiro.</li>' : ''}
        <li><b>Dados coletados:</b> nome e e-mail, para criar e identificar a conta. A senha nunca é enviada: o app envia só uma chave derivada dela, guardada com proteção adicional no servidor.</li>
        <li><b>Uso:</b> salvar a coleção, permitir trocas e partidas entre jogadores${emBeta() ? '' : ' e liberar brindes'}. Outros jogadores veem apenas o seu nome e o nome do seu clube.</li>
        <li><b>Registros de acesso e segurança:</b> guardamos data e hora, endereço IP e o tipo de aparelho e navegador de cada acesso, e o histórico das ações na conta (pacotes, trocas, partidas, resgates e compras), por até 6 meses, como pede o Marco Civil da Internet. Servem para segurança, suporte e prevenção de fraudes, e só a equipe administradora da Versatte vê.</li>
        <li><b>Regras de convivência:</b> contas que usarem nomes ofensivos, fraudarem trocas, criarem várias contas para ganhar vantagem ou violarem estes termos podem ser suspensas por um período ou banidas. O motivo aparece para a conta ao tentar entrar.</li>
        <li><b>Seus direitos (LGPD):</b> pedir acesso, correção ou exclusão da conta a qualquer momento pelos canais da Versatte.</li>
        ${emBeta() ? '' : `<li><b>Brindes:</b> sujeitos à disponibilidade e às regras da campanha. Os marcos de 25%, 50% e 75% dão cupons; o prêmio físico vem ao completar a coleção. Cartas conseguidas só durante o beta tester não contam para os brindes.</li>
        <li><b>CPF no prêmio físico:</b> para resgatar um prêmio físico, a conta informa o CPF. Ele serve só para garantir 1 prêmio físico por CPF em cada coleção: guardamos apenas um código derivado do CPF, que não permite recuperar o número. A entrega é combinada pela Versatte.</li>`}
        <li><b>Trocas:</b> só cartas repetidas entram em troca; cada conta fica sempre com pelo menos 1 cópia de cada carta.</li>
        <li><b>Idade mínima: ${MIN_AGE} anos.</b> O jogo tem pacotes de cartas sorteadas${emBeta() ? '' : ' que podem ser comprados com dinheiro'} e não é destinado a crianças nem a adolescentes. No cadastro, a data de nascimento é usada só para conferir a idade e não é guardada: guardamos apenas o registro de que a conta declarou ser maior de idade.</li>
        ${emBeta() ? '' : `<li><b>Compras:</b> pagas na InfinitePay, por Pix ou cartão de crédito. Os dados do cartão ficam com a InfinitePay e não passam pelo Versatte. Os pacotes entram na conta depois que o pagamento é confirmado. Limite de ${fmtMoney(SHOP.limitPerDay)} por dia por conta. Em caso de estorno, os pacotes ainda não abertos daquela compra são retirados da conta.</li>`}
        <li><b>Probabilidades:</b> as chances de cada raridade ficam na Loja, sempre visíveis.</li>
      </ul>
      <button class="btn primary wide" data-close>Entendi</button>
    </div>`);
}

// ============================================================
//  PERFIL
// ============================================================
const LAYOUT_KEY = 'versatte-layout';
const layoutPref = () => { try { return localStorage.getItem(LAYOUT_KEY) || 'auto'; } catch { return 'auto'; } };

export function openProfile(app) {
  const s = sheet(`
    <div class="profile">
      <div class="pf-av">${esc((state.user?.name || '?')[0].toUpperCase())}</div>
      <h2>${esc(state.user?.name || '')}</h2>
      <p class="muted">${esc(state.user?.email || '')}</p>
      ${isOnline() && onlineMe()?.beta ? '<p class="pf-beta"><span class="beta-tag">Beta tester</span><span>Obrigado por testar o Versatte Cards!</span></p>' : ''}
      <div class="stat-row">
        <div><b>${state.stats.opened}</b><span>pacotes</span></div>
        <div><b>${state.stats.cards}</b><span>cartas</span></div>
        ${emBeta() ? `<div><b>${state.coins}</b><span>moedas</span></div>` : `<div><b>${Object.keys(state.claimed).length}</b><span>prêmios</span></div>`}
      </div>
      <div class="pf-layout">
        <span>Layout da tela</span>
        <div class="seg small">${[['auto', 'Automático'], ['mobile', 'Celular'], ['desktop', 'Computador']].map(([k, l]) => `<button data-layout="${k}" class="${layoutPref() === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      </div>
      <label class="toggle"><span>${icon.sound} Sons</span><input type="checkbox" data-set="sound" ${state.settings.sound ? 'checked' : ''}><i></i></label>
      <label class="toggle"><span>${icon.sparkle} Brilho pelo giroscópio</span><input type="checkbox" data-set="tilt" ${state.settings.tilt ? 'checked' : ''}><i></i></label>
      <label class="toggle"><span>${icon.play} Intro ao abrir o app</span><input type="checkbox" data-set="intro" ${state.settings.intro ? 'checked' : ''}><i></i></label>
      <label class="toggle"><span>${icon.bug} Modo debug</span><input type="checkbox" data-set="debug" ${state.settings.debug ? 'checked' : ''}><i></i></label>
      ${isOnline() && isAdmin() ? `<button class="btn premium wide pf-admin" data-admin>${icon.shield} Painel do administrador</button>` : ''}
      ${isOnline()
        ? `<div class="pf-acc"><span><i class="dot-ok"></i> Conta online${onlineMe()?.admin ? ' · administrador' : ''}</span><button class="btn ghost sm" data-logout>Sair da conta</button></div>`
        : `<div class="pf-acc"><span><i class="dot-off"></i> Modo offline (demonstração)</span><button class="btn primary sm" data-login>Entrar / criar conta</button></div>`}
      <p class="fine"><span class="badge-18" aria-hidden="true">${MIN_AGE}+</span> Versatte Cards · jogo para maiores de ${MIN_AGE} anos · desenvolvido por Beyond Bits</p>
    </div>`);
  s.node.addEventListener('click', e => {
    const lb = e.target.closest('[data-layout]');
    if (lb) {
      sfx.tap();
      try { if (lb.dataset.layout === 'auto') localStorage.removeItem(LAYOUT_KEY); else localStorage.setItem(LAYOUT_KEY, lb.dataset.layout); } catch { /* sem armazenamento */ }
      s.node.querySelectorAll('[data-layout]').forEach(x => x.classList.toggle('on', x === lb));
      window.versatteLayout?.();
      return;
    }
    if (e.target.closest('[data-admin]')) { sfx.tap(); s.close(); app.go('admin'); return; }
    if (e.target.closest('[data-logout]')) { logout(); location.hash = '#/home'; location.reload(); }
    if (e.target.closest('[data-login]')) { s.close(); app.boot({ forceAuth: true }); }
  });
  s.node.addEventListener('change', e => {
    const k = e.target.dataset.set;
    if (!k) return;
    state.settings[k] = e.target.checked; save();
    app.refresh();
  });
}
