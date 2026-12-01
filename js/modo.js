// ============================================================
//  MODO DA APLICAÇÃO: 'normal' (jogo completo) ou 'beta' (beta tester)
//  Liga e desliga com um clique no painel do administrador. O modo
//  fica guardado no banco e quem manda é o servidor; o app só espelha.
//  Módulo compartilhado: app e servidor seguem as mesmas regras.
//
//  No beta:
//   • sem as coleções DOOMSDAY e Mascotes (nem a vaga de mascote no Modo Clube);
//   • sem compras com dinheiro e sem prêmios (cupons e brindes);
//   • moedas de partidas e torneios em dobro e pacotes de moedas pela metade.
//  De volta ao normal, tudo volta como era. As cartas conseguidas só
//  durante o beta não contam para os prêmios: os períodos de beta
//  ficam guardados (`periodos`) e cada carta tem a data da 1ª e da
//  última cópia.
// ============================================================
import { COLLECTIONS, SHOP, COINS } from './data.js';

export const BETA = {
  ocultas: ['juizo-final', 'mascotes'],                  // coleções fora do beta
  moedas: 2,                                             // multiplicador das moedas de partidas e torneios (e do teto diário)
  precos: { basico: 60, premium: 150, lendario: 450 },   // troca de moedas por pacote (normal: 120 / 300 / 900)
};

export const MSG_BETA = {
  colecao: 'Esta coleção não faz parte do beta tester.',
  compras: 'No beta tester não há compras com dinheiro: ganhe moedas jogando e troque por pacotes na Loja.',
  premios: 'No beta tester não há prêmios.',
};

let atual = { modo: 'normal', periodos: [] };

/** Atualiza o modo com o que veio do servidor ({ modo, periodos }). Devolve true se o modo mudou. */
export function definirModo(c = {}) {
  const modo = c?.modo === 'beta' ? 'beta' : 'normal';
  const periodos = Array.isArray(c?.periodos)
    ? c.periodos.filter(p => p && Number.isFinite(+p.de)).map(p => ({ de: +p.de, ate: p.ate == null ? null : +p.ate }))
    : atual.periodos;
  const mudou = modo !== atual.modo;
  atual = { modo, periodos };
  return mudou;
}
export const modoAtual = () => atual.modo;
export const emBeta = () => atual.modo === 'beta';
export const periodosBeta = () => atual.periodos;

/** Coleção (ou carta) disponível no modo atual. */
export const colecaoNoModo = id => !(emBeta() && BETA.ocultas.includes(id));
export const colecoesDoModo = () => COLLECTIONS.filter(c => colecaoNoModo(c.id));
export const cartaNoModo = card => !!card && colecaoNoModo(card.collection);

/** Preço em moedas do pacote na Loja, no modo atual. */
export function precoMoedas(type) {
  const o = SHOP.coinOffers.find(x => x.type === type);
  if (!o) return null;
  return emBeta() ? BETA.precos[type] ?? o.price : o.price;
}
/** Multiplicador das moedas de partidas e torneios (e do teto diário delas). */
export const multMoedas = () => (emBeta() ? BETA.moedas : 1);
export const moedasBoasVindas = () => COINS.welcome * multMoedas();

/**
 * A carta conta para os prêmios? Não conta a que só foi conseguida durante o beta
 * (a 1ª e a última cópia caíram dentro de um período beta). Conseguiu de novo fora do beta: passa a contar.
 */
export function cartaValePremio(o, periodos = atual.periodos) {
  if (!o || !(o.n > 0)) return false;
  if (!periodos.length) return true;
  const noBeta = t => t != null && periodos.some(p => t >= p.de && (p.ate == null || t < p.ate));
  return !(noBeta(o.first) && noBeta(o.last));
}
