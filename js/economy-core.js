// ============================================================
//  NÚCLEO DA ECONOMIA (puro: sem DOM, sem localStorage)
//  Usado pelo app no modo offline (sobre o state local) e pelo
//  servidor no modo online (sobre o perfil do banco) — a regra é
//  a mesma nos dois lados.
//
//  Perfil (p): { owned: {uid:{n,first,last}}, coins, premiumPacks,
//    inv:{basico,lendario}, paid:{premium,lendario} (quantos desses pacotes
//    foram comprados: só eles abrem coleções paidOnly), lastFreeDay, pity, forceNext, forceCard,
//    claimed:{prizeId:{code,at}}, stats:{opened,free,premium,cards,spent} }
// ============================================================
import { PACKS, RARITIES, RARITY_ORDER, COLLECTION_BY_ID, COLLECTIONS, PRIZES, SHOP, LEGACY_UIDS, FREE_BONUS } from './data.js';
import { emBeta, colecaoNoModo, precoMoedas, moedasBoasVindas, cartaValePremio, MSG_BETA } from './modo.js';

export class EconomyError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

/** Cartas que mudaram de id (ex.: Juízo Final → DOOMSDAY): as cópias passam para a carta nova. */
export function migrateOwned(owned) {
  for (const [old, uid] of Object.entries(LEGACY_UIDS)) {
    const o = owned[old];
    if (!o) continue;
    const n = owned[uid];
    const when = (a, b, f) => (a == null ? b : b == null ? a : f(a, b));
    owned[uid] = n ? { n: (n.n || 0) + (o.n || 0), first: when(n.first, o.first, Math.min), last: when(n.last, o.last, Math.max) } : o;
    delete owned[old];
  }
  return owned;
}

/** Garante os campos do perfil (perfis novos ou antigos). */
export function normalizeProfile(p = {}) {
  p.owned = migrateOwned(p.owned || {});
  p.coins = p.coins || 0;
  p.premiumPacks = p.premiumPacks || 0;
  p.inv = { basico: 0, lendario: 0, ...(p.inv || {}) };
  // pacotes comprados (antes não se separava): perfil que já comprou conta os premium guardados como comprados
  if (!p.paid) {
    const comprou = Object.values(p.orders || {}).some(v => v > 0) || (p.stats?.spent || 0) > 0;
    p.paid = { premium: comprou ? p.premiumPacks : 0, lendario: 0 };
  }
  p.paid = { premium: Math.max(0, Math.min(p.paid.premium || 0, p.premiumPacks)), lendario: Math.max(0, Math.min(p.paid.lendario || 0, p.inv.lendario || 0)) };
  p.pity = p.pity || 0;
  p.claimed = p.claimed || {};
  p.stats = { opened: 0, free: 0, premium: 0, cards: 0, spent: 0, ...(p.stats || {}) };
  return p;
}

/** Perfil inicial de uma conta nova (bônus de boas-vindas). */
export function newProfile() {
  return normalizeProfile({ premiumPacks: 1, coins: moedasBoasVindas() });   // beta tester: moedas em dobro
}

/** CPF válido: 11 dígitos, não repetidos, com os dois dígitos verificadores corretos (aceita com ou sem máscara). */
export function cpfValido(cpf) {
  const d = String(cpf || '').replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
}

/** Dia (AAAA-MM-DD) no fuso de Brasília — o pacote grátis vira à meia-noite daqui. */
export function dayKeyBR(t = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
}

// ------------------------------------------------------------
//  Sorteio
// ------------------------------------------------------------
function pickRarity(odds, rng) {
  let r = rng();
  for (const id of RARITY_ORDER) {
    r -= odds[id] || 0;
    if (r < 0) return id;
  }
  return RARITY_ORDER.find(id => odds[id] > 0);
}
const pickFrom = (arr, rng) => arr[Math.floor(rng() * arr.length)];

/**
 * Sorteia um pacote (não altera nada).
 * opts: isOwned(uid), rng, force (raridade p/ o melhor slot), pityCount
 */
export function rollPack(collectionId, type, opts = {}) {
  const pack = PACKS[type];
  const col = COLLECTION_BY_ID[collectionId];
  const rng = opts.rng || Math.random;
  const isOwned = opts.isOwned || (() => false);
  const pityHit = !!(pack.pity && (opts.pityCount || 0) + 1 >= pack.pity.after);

  const rarities = pack.slots.map(odds => pickRarity(odds, rng));
  const last = rarities.length - 1;
  if (pityHit && !rarities.includes(pack.pity.rarity)) rarities[last] = pack.pity.rarity;
  if (opts.force && RARITIES[opts.force].order > RARITIES[rarities[last]].order) rarities[last] = opts.force;

  const taken = new Set();
  const cards = rarities.map(rarity => {
    const pool = col.cards.filter(c => c.rarity === rarity);
    let card;
    for (let attempt = 0; attempt < 4; attempt++) {
      const have = pool.filter(c => isOwned(c.uid));
      const missing = pool.filter(c => !isOwned(c.uid));
      if (pack.dupBias && have.length && rng() < pack.dupBias) card = pickFrom(have, rng);
      else if (pack.newBoost && missing.length && rng() < pack.newBoost) card = pickFrom(missing, rng);
      else card = pickFrom(pool, rng);
      if (!taken.has(card.uid)) break; // evita a mesma carta 2x no mesmo pacote
    }
    taken.add(card.uid);
    return card;
  });
  // pacote diário grátis: com FREE_BONUS.chance, a última carta vem da coleção DOOMSDAY
  // (raridade pelas chances do próprio pacote grátis). A coleção em si continua só premium.
  // (no beta tester a DOOMSDAY fica de fora, e o bônus junto)
  const bonusCol = COLLECTION_BY_ID[FREE_BONUS.collection];
  if (type === 'free' && bonusCol && collectionId !== bonusCol.id && colecaoNoModo(bonusCol.id) && rng() < FREE_BONUS.chance) {
    const rarity = pickRarity(pack.slots[last], rng);
    const pool = bonusCol.cards.filter(c => c.rarity === rarity);
    if (pool.length) cards[last] = pickFrom(pool, rng);
  }
  return { cards, hitPity: pityHit };
}

// ------------------------------------------------------------
//  Operações sobre o perfil
// ------------------------------------------------------------
export const countOf = (p, uid) => p.owned[uid]?.n || 0;

export function addCardTo(p, uid, now = Date.now()) {
  const o = p.owned[uid] || { n: 0, first: now };
  o.n += 1; o.last = now;
  p.owned[uid] = o;
  p.stats.cards = (p.stats.cards || 0) + 1;
  return o.n === 1;
}

export function packCountOf(p, type) {
  return type === 'premium' ? p.premiumPacks : (p.inv[type] || 0);
}
/** Quantos pacotes desse tipo foram comprados (só eles abrem coleções paidOnly, como a DOOMSDAY). */
export function paidCountOf(p, type) {
  return Math.min(p.paid?.[type] || 0, packCountOf(p, type));
}
/** Credita pacotes comprados (compra com dinheiro, compra simulada ou debug de administrador). */
export function addPaidPacks(p, type, n) {
  if (!n) return;
  if (type === 'premium') p.premiumPacks += n; else p.inv[type] = (p.inv[type] || 0) + n;
  p.paid = { premium: 0, lendario: 0, ...(p.paid || {}) };
  if (type in p.paid) p.paid[type] += n;
}
export const PAID_ONLY_MSG = 'A DOOMSDAY só abre com pacotes comprados na Loja. Os pacotes ganhos (boas-vindas, moedas e partidas) abrem as outras coleções.';

/**
 * Abre um pacote: confere se pode, consome, sorteia e grava as cartas no perfil.
 * Lança EconomyError('sem-pacote' | 'gratis-usado' | 'so-premium' | 'colecao').
 * @returns {{ cards: {uid, isNew, points, copies}[], points }}
 */
export function applyOpenPack(p, collectionId, type, { today = dayKeyBR(), now = Date.now(), rng = Math.random } = {}) {
  normalizeProfile(p);
  const col = COLLECTION_BY_ID[collectionId];
  if (!col || !PACKS[type]) throw new EconomyError('colecao', 'Coleção ou pacote inválido');
  if (!colecaoNoModo(collectionId)) throw new EconomyError('fora-do-beta', MSG_BETA.colecao);
  if (col.premiumOnly && (type === 'free' || type === 'basico')) throw new EconomyError('so-premium', 'Esta coleção só sai em pacotes premium ou lendários');
  if (type === 'free') {
    if (p.lastFreeDay === today) throw new EconomyError('gratis-usado', 'Pacote diário já aberto hoje');
    p.lastFreeDay = today;
  } else {
    const total = packCountOf(p, type), pagos = paidCountOf(p, type);
    if (total <= 0) throw new EconomyError('sem-pacote', 'Você não tem esse pacote');
    if (col.paidOnly && pagos <= 0) throw new EconomyError('so-comprado', PAID_ONLY_MSG);
    // coleção paidOnly gasta um comprado; as outras gastam primeiro os ganhos (os comprados ficam para a DOOMSDAY)
    if (type in p.paid && (col.paidOnly || total - pagos <= 0)) p.paid[type] -= 1;
    if (type === 'premium') p.premiumPacks -= 1; else p.inv[type] -= 1;
  }

  const { cards } = rollPack(collectionId, type, { isOwned: uid => countOf(p, uid) > 0, force: p.forceNext, pityCount: p.pity, rng });
  p.forceNext = null;
  const forced = p.forceCard && col.cards.find(c => c.uid === p.forceCard);
  if (forced && !cards.some(c => c.uid === forced.uid)) cards[cards.length - 1] = forced;
  p.forceCard = null;
  if (type === 'premium') p.pity = cards.some(c => c.rarity === 'especial') ? 0 : p.pity + 1;

  let points = 0;
  const result = cards.map(card => {
    const isNew = addCardTo(p, card.uid, now);
    const pts = isNew ? 0 : RARITIES[card.rarity].points;
    points += pts;
    return { uid: card.uid, isNew, points: pts, copies: countOf(p, card.uid) };
  });
  p.coins += points;
  p.stats.opened = (p.stats.opened || 0) + 1;
  p.stats[type] = (p.stats[type] || 0) + 1;
  return { cards: result, points };
}

/** Troca moedas por pacote (Loja). */
export function applyExchange(p, type) {
  normalizeProfile(p);
  const offer = SHOP.coinOffers.find(o => o.type === type);
  if (!offer) throw new EconomyError('oferta', 'Oferta inválida');
  const price = precoMoedas(type);                 // beta tester: pela metade
  if (p.coins < price) throw new EconomyError('sem-moedas', 'Moedas insuficientes');
  p.coins -= price;
  if (type === 'premium') p.premiumPacks += 1; else p.inv[type] = (p.inv[type] || 0) + 1;
  return { ...offer, price };
}

/** Compra simulada (modo offline/demonstração, ou servidor sem pagamentos configurados). */
export function applyPurchase(p, offerId) {
  normalizeProfile(p);
  if (emBeta()) throw new EconomyError('beta', MSG_BETA.compras);
  const o = SHOP.offers.find(x => x.id === offerId);
  if (!o) throw new EconomyError('oferta', 'Oferta inválida');
  addPaidPacks(p, 'premium', o.packs + (o.bonus || 0));
  p.stats.spent = (p.stats.spent || 0) + o.price;
  return o;
}

// ------------------------------------------------------------
//  Compra com dinheiro (InfinitePay): o servidor cria o pedido a
//  partir da oferta e, quando o pagamento é confirmado, credita o
//  conteúdo GUARDADO no pedido (se o preço mudar depois, vale o pedido).
// ------------------------------------------------------------
/** Oferta paga → { id, descricao, valor (centavos), conteudo }. */
export function paidOffer(offerId) {
  const o = SHOP.offers.find(x => x.id === offerId);
  if (!o) return null;
  const total = o.packs + (o.bonus || 0);
  return {
    id: o.id,
    descricao: `Versatte Cards: ${total} pacote${total > 1 ? 's' : ''} premium${o.bonus ? ` (${o.packs} + ${o.bonus} de bônus)` : ''}`,
    valor: Math.round(o.price * 100),
    conteudo: { premium: total },
  };
}

/** Credita um pedido pago. Idempotente: o perfil guarda os pedidos já creditados. */
export function applyPaidOrder(p, order, now = Date.now()) {
  normalizeProfile(p);
  p.orders = p.orders || {};
  if (p.orders[order.id]) return false;
  const c = order.conteudo || {};
  addPaidPacks(p, 'premium', c.premium || 0);
  addPaidPacks(p, 'lendario', c.lendario || 0);
  if (c.basico) p.inv.basico = (p.inv.basico || 0) + c.basico;
  p.coins += c.moedas || 0;
  p.stats.spent = Math.round(((p.stats.spent || 0) + order.valor / 100) * 100) / 100;
  p.orders[order.id] = now;
  return true;
}

/** Estorno: tira os pacotes da compra que ainda não foram abertos. Devolve quantos saíram. */
export function revertPaidOrder(p, order) {
  normalizeProfile(p);
  p.orders = p.orders || {};
  if (!p.orders[order.id] || p.orders[order.id] < 0) return null;
  const c = order.conteudo || {};
  const out = { premium: Math.min(p.premiumPacks, c.premium || 0) };
  p.premiumPacks -= out.premium;
  for (const t of ['basico', 'lendario']) if (c[t]) { out[t] = Math.min(p.inv[t] || 0, c[t]); p.inv[t] -= out[t]; }
  // os pacotes retirados são os comprados
  for (const t of ['premium', 'lendario']) if (out[t]) p.paid[t] = Math.max(0, (p.paid[t] || 0) - out[t]);
  p.paid.premium = Math.min(p.paid.premium, p.premiumPacks); p.paid.lendario = Math.min(p.paid.lendario, p.inv.lendario || 0);
  if (c.moedas) { out.moedas = Math.min(p.coins, c.moedas); p.coins -= out.moedas; }
  p.stats.spent = Math.max(0, Math.round(((p.stats.spent || 0) - order.valor / 100) * 100) / 100);
  p.orders[order.id] = -1;   // marcado como estornado (não credita de novo)
  return out;
}

/** Idade completa em `today` (AAAA-MM-DD, fuso de Brasília) para a data de nascimento AAAA-MM-DD; null se inválida. */
export function ageOn(birth, today = dayKeyBR()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth || ''));
  if (!m) return null;
  const [y, mo, d] = m.slice(1).map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  const [ty, tm, td] = today.split('-').map(Number);
  const age = ty - y - (tm < mo || (tm === mo && td < d) ? 1 : 0);
  return age >= 0 && age <= 120 ? age : null;
}

/**
 * Progresso na coleção. premio: true conta só as cartas que valem para os prêmios
 * (as conseguidas só durante o beta tester ficam de fora).
 */
export function progressOf(p, collectionId, { premio = false } = {}) {
  const col = COLLECTION_BY_ID[collectionId];
  const have = col.cards.filter(c => (premio ? cartaValePremio(p.owned[c.uid]) : countOf(p, c.uid) > 0)).length;
  return { have, total: col.cards.length, pct: have / col.cards.length };
}

export function prizeStatusOf(p, prize) {
  if (p.claimed[prize.id]) return 'claimed';
  if (emBeta()) return 'locked';                   // beta tester: sem prêmios
  if (prize.collection === null) return COLLECTIONS.every(c => progressOf(p, c.id, { premio: true }).pct >= 1) ? 'ready' : 'locked';
  return progressOf(p, prize.collection, { premio: true }).pct >= prize.at ? 'ready' : 'locked';
}

/** Resgata um prêmio se a coleção já chegou no marco. */
export function applyClaim(p, prizeId, { now = Date.now(), rng = Math.random } = {}) {
  normalizeProfile(p);
  if (emBeta()) throw new EconomyError('beta', MSG_BETA.premios);
  const prize = PRIZES.find(x => x.id === prizeId);
  if (!prize) throw new EconomyError('premio', 'Prêmio inválido');
  if (prizeStatusOf(p, prize) !== 'ready') throw new EconomyError('premio-bloqueado', 'Prêmio ainda não liberado');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = `VS-${prize.id.toUpperCase().replace('-', '')}-${Array.from({ length: 4 }, () => alphabet[Math.floor(rng() * alphabet.length)]).join('')}`;
  p.claimed[prize.id] = { code, at: now };
  return code;
}
