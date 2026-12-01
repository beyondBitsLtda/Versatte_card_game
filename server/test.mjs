// ============================================================
//  Teste de ponta a ponta da API (Worker + SQL em PGlite)
//  Dois jogadores: cadastro, login, pacote, loja, troca, amistoso
//  online ao vivo (intervalo, substituições, desistência), torneio online,
//  maioridade (18+) e compras pela InfinitePay (com um simulador local:
//  nenhuma cobrança real). Rode com: node test.mjs
// ============================================================
import { spawn } from 'node:child_process';
import http from 'node:http';
import { webcrypto as crypto } from 'node:crypto';

const PORT = +(process.env.TEST_PORT || 8811);
const API = `http://127.0.0.1:${PORT}`;

// ---- simulador da InfinitePay: /links devolve um link; /payment_check só diz "pago" para o que o teste pagou
const IP_PORT = PORT + 1, IP_URL = `http://127.0.0.1:${IP_PORT}`;
const ip = { links: [], pagos: new Map(), checks: 0 };
const ipSrv = http.createServer(async (req, res) => {
  let s = ''; for await (const c of req) s += c;
  const b = JSON.parse(s || '{}');
  const send = o => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (b.handle !== 'versatte-teste') { res.writeHead(403); return res.end('{"error":"handle"}'); }
  if (req.url === '/links') { ip.links.push(b); return send({ url: `${IP_URL}/checkout/${b.order_nsu}` }); }
  if (req.url === '/payment_check') {
    ip.checks++;
    const p = ip.pagos.get(b.order_nsu);
    const pago = !!p && p.transacao === b.transaction_nsu && p.slug === b.slug;
    return send({ success: true, paid: pago, amount: p?.amount ?? 0, paid_amount: p?.amount ?? 0, installments: 1, capture_method: 'pix' });
  }
  res.writeHead(404); res.end('{}');
});
await new Promise(r => ipSrv.listen(IP_PORT, '127.0.0.1', r));

const srv = spawn(process.execPath, ['dev.mjs'], {
  cwd: new URL('.', import.meta.url),
  env: { ...process.env, PORT: String(PORT), INFINITEPAY_HANDLE: 'versatte-teste', INFINITEPAY_API_URL: IP_URL, VERSATTE_ADMINS: 'Chefe@Versatte.test, outra@versatte.test' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise(r => srv.stdout.on('data', d => String(d).includes('Versatte API') && r()));

let falhas = 0;
const ok = (c, msg) => { console.log(c ? '✔' : '✘', msg); if (!c) falhas++; };
const call = async (method, path, body, token, extra = {}) => {
  // cadastro sem data de nascimento no corpo → um adulto (as contas dos testes antigos)
  if (path === '/auth/cadastro' && body && !('nascimento' in body)) body = { nascimento: '1990-05-10', ...body };
  const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); return { status: r.status, ...j, _: j };
};

// a mesma derivação do navegador (PBKDF2-SHA512 em rodadas, sal do e-mail)
async function chave(email, senha) {
  const enc = new TextEncoder();
  const sal = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('versatte:' + email.trim().toLowerCase())));
  let material = enc.encode(senha), bits;
  for (let i = 0; i < 3; i++) {
    const k = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits']);
    bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: sal, iterations: 70000, hash: 'SHA-512' }, k, 256);
    material = new Uint8Array(bits);
  }
  return Buffer.from(bits).toString('base64url');
}

try {
  ok((await call('GET', '/saude')).ok, 'saúde');
  const ka = await chave('ana@admin.local', 'senha-da-ana-123');
  const A = await call('POST', '/auth/cadastro', { email: 'ana@admin.local', nome: 'Ana', chave: ka, aceite: true });
  ok(A.token && A.usuario.admin, 'cadastro da Ana (admin de teste)');
  const dupl = await call('POST', '/auth/cadastro', { email: 'ANA@admin.local', nome: 'Xu', chave: ka, aceite: true });
  ok(dupl.status === 409, 'e-mail repetido recusado ' + JSON.stringify(dupl._));
  ok((await call('POST', '/auth/cadastro', { email: 'z@z.com', nome: 'Zé', chave: ka })).status === 400, 'sem aceite dos termos → recusado');
  ok((await call('POST', '/auth/entrar', { email: 'ana@admin.local', chave: await chave('ana@admin.local', 'errada') })).status === 401, 'senha errada → 401');
  const login = await call('POST', '/auth/entrar', { email: 'Ana@Admin.local', chave: ka });
  ok(login.token, 'login (e-mail em maiúsculas)');
  const ta = login.token;
  const B = await call('POST', '/auth/cadastro', { email: 'beto@x.com', nome: 'Beto', chave: await chave('beto@x.com', 'senha-do-beto-123'), aceite: true });
  const tb = B.token;
  ok((await call('GET', '/eu', null, 'lixo')).status === 401, 'token inválido → 401');

  const eu = await call('GET', '/eu', null, ta);
  ok(eu.perfil.dados.premiumPacks === 1 && eu.perfil.dados.coins === 100, 'bônus de boas-vindas: 1 premium + 100 moedas');

  const p1 = await call('POST', '/pacote/abrir', { colecao: 'clubes', tipo: 'free' }, ta);
  ok(p1.cards?.length === 3, `pacote grátis abre 3 cartas (${p1.cards?.map(c => c.uid).join(', ')})`);
  ok((await call('POST', '/pacote/abrir', { colecao: 'clubes', tipo: 'free' }, ta)).erro === 'gratis-usado', 'segundo grátis no mesmo dia → recusado');
  ok((await call('POST', '/pacote/abrir', { colecao: 'juizo-final', tipo: 'basico' }, ta)).erro === 'so-premium', 'básico na coleção só-premium → recusado');
  ok((await call('POST', '/pacote/abrir', { colecao: 'juizo-final', tipo: 'premium' }, ta)).erro === 'so-comprado', 'DOOMSDAY: pacote premium de boas-vindas (ganho) não abre');
  const p2 = await call('POST', '/pacote/abrir', { colecao: 'jogadores', tipo: 'premium' }, ta);
  ok(p2.cards?.length === 4 && p2.perfil.dados.premiumPacks === 0, 'premium abre 4 cartas e consome o pacote');
  ok((await call('POST', '/pacote/abrir', { colecao: 'jogadores', tipo: 'premium' }, ta)).erro === 'sem-pacote', 'sem pacote premium → recusado');
  const dbgP = await call('POST', '/debug', { acao: 'premium', n: 1 }, ta);
  ok(dbgP.perfil?.dados.paid?.premium === 1, 'debug do admin dá pacote que conta como comprado');
  const jf = await call('POST', '/pacote/abrir', { colecao: 'juizo-final', tipo: 'premium' }, ta);
  ok(jf.cards?.length === 4 && jf.cards.every(c => c.uid.startsWith('jf')) && jf.perfil.dados.paid.premium === 0 && jf.perfil.dados.premiumPacks === 0, 'DOOMSDAY abre com pacote comprado');
  ok((await call('POST', '/loja/trocar', { tipo: 'lendario' }, ta)).erro === 'sem-moedas', 'trocar sem moedas suficientes → recusado');
  ok((await call('POST', '/loja/trocar', { tipo: 'basico' }, tb)).erro === 'sem-moedas', 'Beto (100 moedas) não troca pacote básico de 120');
  await call('POST', '/debug', { acao: 'moedas', n: 200 }, ta);
  const ex = await call('POST', '/loja/trocar', { tipo: 'basico' }, ta);
  ok(ex.perfil?.dados.inv.basico === 1 && ex.perfil.dados.coins >= 0, 'Ana troca 120 moedas por pacote básico');
  ok((await call('POST', '/debug', { acao: 'moedas', n: 1000 }, tb)).status === 403, 'debug bloqueado para conta comum');
  const dbg = await call('POST', '/debug', { acao: 'todas' }, ta);
  ok(Object.keys(dbg.perfil.dados.owned).length > 100, 'debug (admin) dá todas as cartas');
  ok((await call('POST', '/recompensa', { motivo: 'partida', moedas: 9999 }, ta)).moedas === 120, 'recompensa de partida limitada a 120');
  ok((await call('POST', '/recompensa', { motivo: 'partida', moedas: 50 }, ta)).status === 429, 'recompensas seguidas rápidas demais → 429');

  // clubes
  const clubeAna = { club: { name: 'Ana FC', abbr: 'ANA', crest: 'clube-fla', stadium: 'estadio-maracana', mascot: 'masc-fla', formation: '1-2-1', slots: ['jog-ceni', 'jog-figueroa', 'jog-zico', 'jog-socrates', 'jog-pele-prime'], bench: [null, null, null, null, null] } };
  ok((await call('PUT', '/perfil/clube', { clube: clubeAna }, ta)).versao > 0, 'Ana salva o clube');
  ok((await call('POST', '/convites', { para: B.usuario.id, modo: 'amistoso' }, ta)).erro === 'sem-clube-dele', 'desafio a quem não tem clube → recusado');
  await call('PUT', '/perfil/clube', { clube: { club: { name: 'Beto EC', abbr: 'BET', crest: null, stadium: null, mascot: null, formation: '1-2-1', slots: ['loan', 'loan', null, null, 'loan'], bench: [null, null, null, null, null] } } }, tb);

  // jogadores e convites
  const lista = await call('GET', '/jogadores', null, ta);
  ok(lista._.length === 1 && lista._[0].nome === 'Beto' && lista._[0].online, 'Ana vê o Beto online');

  // troca
  const cv = await call('POST', '/convites', { para: B.usuario.id, modo: 'troca' }, ta);
  const cx = await call('GET', '/caixa', null, tb);
  ok(cx.convites.some(c => c.id === cv.id && c.modo === 'troca'), 'Beto recebe o convite de troca na caixa');
  const acc = await call('POST', `/convites/${cv.id}/responder`, { aceitar: true }, tb);
  ok(acc.troca, 'Beto aceita: troca aberta');
  const ownedBeto = (await call('GET', '/eu', null, tb)).perfil.dados.owned;
  const betoCarta = Object.keys(ownedBeto).find(uid => ownedBeto[uid].n >= 2);     // só repetidas entram em troca
  ok((await call('POST', `/trocas/${acc.troca}/oferta`, { oferta: [{ uid: 'jog-pele-prime', n: 1 }] }, tb)).erro === 'carta', 'oferecer carta que não tem → recusado');
  ok((await call('POST', `/trocas/${acc.troca}/oferta`, { oferta: [{ uid: 'jog-pele-prime', n: 1 }] }, ta)).erro === 'repetida', 'regra v4: oferecer a única cópia → recusado');
  await call('POST', '/debug', { acao: 'copias', uids: ['jog-pele-prime'] }, ta);
  ok((await call('POST', `/trocas/${acc.troca}/oferta`, { oferta: [{ uid: 'jog-pele-prime', n: 2 }] }, ta)).erro === 'repetida', 'regra v4: oferecer as 2 cópias (ficaria sem nenhuma) → recusado');
  await call('POST', `/trocas/${acc.troca}/oferta`, { oferta: [{ uid: 'jog-pele-prime', n: 1 }] }, ta);
  let tr = await call('POST', `/trocas/${acc.troca}/oferta`, betoCarta ? { oferta: [{ uid: betoCarta, n: 1 }] } : { oferta: [] }, tb);
  tr = await call('POST', `/trocas/${acc.troca}/confirmar`, { versao: tr.versao }, ta);
  tr = await call('POST', `/trocas/${acc.troca}/confirmar`, { versao: tr.versao }, tb);
  ok(tr.status === 'concluida' && tr.perfil.dados.owned['jog-pele-prime'], 'troca concluída: Beto recebeu o Pelé Prime');
  ok((await call('GET', '/eu', null, ta)).perfil.dados.owned['jog-pele-prime']?.n === 1, 'regra v4: Ana ficou com 1 cópia do Pelé Prime');

  // amistoso online AO VIVO: 1º tempo → intervalo (substituições) → 2º tempo
  await call('PUT', '/perfil/clube', { clube: { club: { ...clubeAna.club, bench: ['jog-cafu', 'jog-falcao', 'jog-garrincha', null, null] } } }, ta);
  const moedas = async tk => (await call('GET', '/eu', null, tk)).perfil.dados.coins;
  const [ma0, mb0] = [await moedas(ta), await moedas(tb)];
  const am = await call('POST', '/convites', { para: B.usuario.id, modo: 'amistoso', config: { estilo: 'texto', vel: 2 } }, ta);
  ok(am.dados?.config?.estilo === 'texto' && am.dados.config.vel === 2, 'desafiante escolhe estilo e velocidade');
  const aa = await call('POST', `/convites/${am.id}/responder`, { aceitar: true }, tb);
  ok(aa.partida, 'amistoso aceito: partida criada');
  let pa = await call('GET', `/partidas/${aa.partida}`, null, ta);
  const maxMin = Math.max(...pa.resultado.events.map(e => e.min));
  ok(pa.fase === '1t' && pa.estado === undefined && maxMin <= 45 && pa.resultado.events.some(e => e.type === 'half') && !pa.resultado.events.some(e => e.type === 'end'),
    `só o 1º tempo existe (${pa.resultado.score.join(' x ')} no intervalo, sem estado interno)`);
  ok(pa.config.vel === 2 && pa.config.estilo === 'texto' && pa.inicio && pa.lado === 0, 'partida traz configuração, apito inicial e o lado do jogador');
  ok(pa.times[1].players.some(p => p.drawn), 'emprestados do Beto foram sorteados no servidor');
  ok((await call('GET', '/caixa', null, tb)).partidas.find(p => p.id === aa.partida).placar === null, 'caixa não mostra placar de partida em andamento');
  ok((await call('GET', `/partidas/${aa.partida}`, null, (await call('POST', '/auth/cadastro', { email: 'c@x.com', nome: 'Caio', chave: ka, aceite: true })).token)).status === 404, 'terceiro não vê a partida dos outros');
  const ia = await call('POST', `/partidas/${aa.partida}/intervalo`, {}, ta);
  ok(ia.prazo && ia.elenco?.onField?.length === 5 && ia.elenco.bench.length === 3 && ia.elenco.subsLeft === 3, 'intervalo abre a janela de substituição com o elenco');
  const ib = await call('POST', `/partidas/${aa.partida}/intervalo`, {}, tb);
  ok(Date.parse(ib.prazo) === Date.parse(ia.prazo), 'o prazo do intervalo é o mesmo para os dois');
  pa = await call('POST', `/partidas/${aa.partida}/substituicoes`, { trocas: [{ out: 2, in: 0 }, { out: 2, in: 1 }, { out: 99, in: 0 }] }, ta);
  ok(pa.fase === '1t' && pa.subs_ok[0] && !pa.subs_ok[1], 'Ana substituiu; 2º tempo espera o Beto');
  pa = await call('POST', `/partidas/${aa.partida}/substituicoes`, { trocas: [] }, tb);
  const subs = pa.resultado.events.filter(e => e.type === 'sub' && e.manual);
  ok(pa.fase === 'fim' && pa.resultado.events.some(e => e.type === 'end') && subs.length === 1 && subs[0].min === 45 && subs[0].team === 0,
    `2º tempo simulado depois das trocas (final ${pa.resultado.score.join(' x ')}, 1 troca válida aplicada)`);
  const [ma1, mb1] = [await moedas(ta), await moedas(tb)];
  ok(ma1 - ma0 === pa.recompensa[A.usuario.id].coins && mb1 - mb0 === pa.recompensa[B.usuario.id].coins, 'moedas creditadas só no fim');
  ok((await call('GET', '/caixa', null, tb)).partidas.find(p => p.id === aa.partida).placar === null, 'placar escondido até o Beto assistir');
  await call('POST', `/partidas/${aa.partida}/vista`, {}, tb);
  ok((await call('GET', '/caixa', null, tb)).partidas.find(p => p.id === aa.partida).placar?.length === 2, 'depois de assistir, o placar aparece');

  // desistência
  const am2 = await call('POST', '/convites', { para: B.usuario.id, modo: 'amistoso', config: {} }, ta);
  const aa2 = await call('POST', `/convites/${am2.id}/responder`, { aceitar: true }, tb);
  const d = await call('POST', `/partidas/${aa2.partida}/desistir`, { min: 30 }, tb);
  ok(d.fase === 'fim' && d.resultado.forfeit === 1 && d.resultado.score[0] >= 3 && d.resultado.score[1] === 0 && d.recompensa[B.usuario.id].coins === 0,
    `Beto desiste: W.O. ${d.resultado.score.join(' x ')} e sem moedas`);
  const d2 = await call('GET', `/partidas/${aa2.partida}`, null, ta);
  ok(d2.resultado.forfeit === 1 && d2.recompensa[A.usuario.id].coins > 0, 'Ana vê a desistência e ganha a vitória');

  // regra v4: Ana enche o teto diário de 1.500 moedas de partida antes do torneio online
  for (let i = 0; i < 6; i++) await call('POST', '/recompensa', { motivo: 'campeonato', moedas: 400 }, ta);
  ok((await call('POST', '/recompensa', { motivo: 'campeonato', moedas: 400 }, ta)).moedas === 0, 'teto diário de 1.500 moedas de partida atingido');
  const moedasAnaAntesTorneio = await moedas(ta);

  // torneio online (rodadas ao vivo)
  const tor = await call('POST', '/torneios', { nome: 'Copa dos Amigos', formato: 'mata', convidados: [B.usuario.id], config: { estilo: 'botao', vel: 4 } }, ta);
  ok(tor.id && tor.estado?.config?.vel === 4, 'torneio criado com convite e configuração');
  const cxb = await call('GET', '/caixa', null, tb);
  const ct = cxb.convites.find(c => c.modo === 'torneio');
  await call('POST', `/convites/${ct.id}/responder`, { aceitar: true }, tb);
  let t = await call('POST', `/torneios/${tor.id}/iniciar`, {}, ta);
  ok(t.status === 'andamento' && t.participantes.length === 4 && t.estado.config.vel === 4, 'torneio iniciado com 2 humanos + 2 robôs');
  const jogarMinhas = async tk => {
    const cx = await call('GET', '/caixa', null, tk);
    for (const p of cx.partidas.filter(p => p.torneio_id === tor.id && p.fase !== 'fim')) {
      await call('POST', `/partidas/${p.id}/intervalo`, {}, tk);
      await call('POST', `/partidas/${p.id}/substituicoes`, { trocas: [] }, tk);
    }
    for (const p of (await call('GET', '/caixa', null, tk)).partidas.filter(p => p.torneio_id === tor.id && !p.vista)) await call('POST', `/partidas/${p.id}/vista`, {}, tk);
  };
  let viuAoVivo = false;
  for (let guard = 0; guard < 8 && t.status === 'andamento'; guard++) {
    const alive = t.estado.rounds[t.estado.round].flatMap(g => [g.a, g.b]);
    if (alive.includes(A.usuario.id)) t = await call('POST', `/torneios/${tor.id}/pronto`, {}, ta);
    if (t.status === 'andamento' && alive.includes(B.usuario.id)) t = await call('POST', `/torneios/${tor.id}/pronto`, {}, tb);
    if (t.estado?.emJogo) {
      const g = t.estado.rounds[t.estado.round].find(g => g.partida);
      const p = g && await call('GET', `/partidas/${g.partida}`, null, alive.includes(A.usuario.id) ? ta : tb);
      if (p?.fase === '1t' && p.config.mata && p.config.vel === 4) viuAoVivo = true;
    }
    await jogarMinhas(ta); await jogarMinhas(tb);
    t = await call('GET', `/torneios/${tor.id}`, null, ta);
    if (t.status === 'andamento' && !alive.includes(A.usuario.id) && !alive.includes(B.usuario.id)) break;
  }
  ok(viuAoVivo, 'rodada do torneio vira partida ao vivo (mata-mata, velocidade do organizador)');
  ok(t.status === 'encerrado' && t.campeao, `torneio encerrado — campeão: ${t.participantes.find(p => p.id === t.campeao)?.nome}`);
  const eAna = (await call('GET', '/eu', null, ta)).perfil.dados;
  ok(eAna.coins === moedasAnaAntesTorneio, `regra v4: partidas e prêmio do torneio online não passam do teto diário (moedas da Ana: ${moedasAnaAntesTorneio} → ${eAna.coins})`);
  ok(Object.values(eAna.pagoOnline || {}).length > 0 && Object.values(eAna.pagoOnline).slice(-1)[0] === 0, 'regra v4: o app vê quanto entrou de fato na partida online (pagoOnline = 0)');

  // ---------------- prêmio físico: CPF (regra v4) ----------------
  const cpfAna = '529.982.247-25', cpfDani = '168.995.350-09';
  ok((await call('POST', '/premio/resgatar', { premio: 'cl-25' }, ta)).codigo, 'cupom (25%) não pede CPF');
  ok((await call('POST', '/premio/resgatar', { premio: 'cl-100' }, ta)).erro === 'cpf', 'prêmio físico sem CPF → recusado');
  ok((await call('POST', '/premio/resgatar', { premio: 'cl-100', cpf: '111.111.111-11' }, ta)).erro === 'cpf', 'prêmio físico com CPF inválido → recusado');
  ok((await call('POST', '/premio/resgatar', { premio: 'cl-100', cpf: cpfAna }, ta)).codigo, 'prêmio físico com CPF válido → resgatado');
  ok((await call('POST', '/premio/resgatar', { premio: 'master', cpf: cpfAna }, ta)).codigo, 'o mesmo CPF resgata o Kit Lendário (outra "coleção")');
  const kd = await chave('dani@admin.local', 'senha-da-dani-123');
  const D = await call('POST', '/auth/cadastro', { email: 'dani@admin.local', nome: 'Dani', chave: kd, aceite: true, nascimento: '1990-05-10' }, null, { 'cf-connecting-ip': '10.0.0.9' });
  await call('POST', '/debug', { acao: 'todas' }, D.token);
  const usado = await call('POST', '/premio/resgatar', { premio: 'cl-100', cpf: cpfAna }, D.token);
  ok(usado.status === 409 && usado.erro === 'cpf-usado', 'regra v4: CPF que já resgatou o prêmio físico de Clubes, em outra conta → recusado');
  ok((await call('POST', '/premio/resgatar', { premio: 'cl-100', cpf: cpfDani }, D.token)).codigo, 'outra conta com o próprio CPF → resgatado');

  // ---------------- maioridade (18+) ----------------
  const outroIp = n => ({ 'cf-connecting-ip': `10.0.0.${n}` });   // o cadastro tem limite por IP
  const hoje = new Date(), menorNasc = `${hoje.getFullYear() - 17}-01-01`;
  const kc = await chave('carla@x.com', 'senha-da-carla-123');
  ok((await call('POST', '/auth/cadastro', { email: 'carla@x.com', nome: 'Carla', chave: kc, aceite: true, nascimento: undefined }, null, outroIp(1))).erro === 'nascimento', '18+: cadastro sem data de nascimento → recusado');
  const menor = await call('POST', '/auth/cadastro', { email: 'carla@x.com', nome: 'Carla', chave: kc, aceite: true, nascimento: menorNasc }, null, outroIp(2));
  ok(menor.status === 403 && menor.erro === 'menor', '18+: cadastro de menor de idade → 403');
  ok((await call('POST', '/auth/cadastro', { email: 'carla@x.com', nome: 'Carla', chave: kc, aceite: true, nascimento: '2007-02-30' }, null, outroIp(3))).erro === 'nascimento', '18+: data impossível → recusada');
  ok((await call('GET', '/eu', null, ta)).usuario.maior === true, '18+: conta criada com data de adulto fica marcada como maior');
  ok((await call('POST', '/eu/maioridade', { nascimento: menorNasc }, tb)).status === 403, '18+: confirmar idade com data de menor → 403');
  ok((await call('POST', '/eu/maioridade', { nascimento: '1985-12-01' }, tb)).maior === true, '18+: confirmar idade de adulto');

  // ---------------- compras pela InfinitePay (simulador) ----------------
  ok((await call('GET', '/saude')).pagamentos === true, 'pagamentos ativos com INFINITEPAY_HANDLE');
  ok((await call('POST', '/loja/comprar', { oferta: 'p1' }, ta)).status === 410, 'compra simulada desligada quando a InfinitePay está configurada');
  ok((await call('POST', '/pagamento/criar', { oferta: 'xx' }, ta)).erro === 'oferta', 'oferta inexistente → recusada');
  const premiumAntes = (await call('GET', '/eu', null, ta)).perfil.dados.premiumPacks;
  const c1 = await call('POST', '/pagamento/criar', { oferta: 'p5', volta: 'http://127.0.0.1:8765/' }, ta);
  const enviado = ip.links.at(-1);
  ok(c1.url === `${IP_URL}/checkout/${c1.pedido}`, 'cria o pedido e devolve o link de pagamento');
  ok(enviado.order_nsu === c1.pedido && enviado.items[0].price === 1990 && enviado.items[0].quantity === 1 && /6 pacotes premium/.test(enviado.items[0].description),
    `InfinitePay recebe order_nsu, preço em centavos e descrição (${enviado.items[0].description})`);
  ok(enviado.redirect_url === 'http://127.0.0.1:8765/' && !enviado.webhook_url && enviado.customer?.name === 'Ana', 'volta para o jogo; sem webhook em endereço que não é https; comprador pré-preenchido');
  ok((await call('POST', '/pagamento/confirmar', { pedido: c1.pedido }, ta)).pedido.status === 'criado', 'antes de pagar: pedido continua aberto');
  const falso = await call('POST', '/pagamento/webhook', { order_nsu: c1.pedido, transaction_nsu: 'tx-falsa', invoice_slug: 'slug-falso', amount: 1990 });
  ok(falso.status === 400 && (await call('GET', '/eu', null, ta)).perfil.dados.premiumPacks === premiumAntes, 'webhook falso (não conferido na InfinitePay) não credita nada');
  ip.pagos.set(c1.pedido, { transacao: 'tx-1', slug: 'slug-1', amount: 1990 });
  const wh = await call('POST', '/pagamento/webhook', { order_nsu: c1.pedido, transaction_nsu: 'tx-1', invoice_slug: 'slug-1', amount: 1990, receipt_url: 'https://recibo.infinitepay.io/abc' });
  ok(wh._.ok === true && wh._.status === 'creditado', 'webhook verdadeiro → conferido no payment_check e creditado');
  const eu6 = (await call('GET', '/eu', null, ta)).perfil.dados;
  ok(eu6.premiumPacks === premiumAntes + 6, '+6 pacotes premium na conta (5 + 1 de bônus)');
  ok(eu6.paid.premium === Math.min(eu6.premiumPacks, (eu6.paid.premium)) && eu6.paid.premium >= 6, `os 6 pacotes pagos contam como comprados (${eu6.paid.premium} comprados de ${eu6.premiumPacks})`);
  await call('POST', '/pagamento/webhook', { order_nsu: c1.pedido, transaction_nsu: 'tx-1', invoice_slug: 'slug-1' });
  const conf = await call('POST', '/pagamento/confirmar', { pedido: c1.pedido, transacao: 'tx-1', slug: 'slug-1' }, ta);
  ok(conf.pedido.status === 'creditado' && conf.perfil.dados.premiumPacks === premiumAntes + 6, 'webhook repetido e volta do checkout não creditam de novo');
  ok(conf.pedido.recibo === 'https://recibo.infinitepay.io/abc' && !('orders' in conf.perfil.dados), 'comprovante guardado; controle interno não vai para o app');
  ok((await call('POST', '/pagamento/confirmar', { pedido: c1.pedido }, tb)).status === 404, 'outro jogador não vê o pedido');
  ok((await call('POST', '/pagamento/webhook', { order_nsu: crypto.randomUUID() })).ignorado === true, 'webhook de pedido desconhecido é ignorado');
  // volta do checkout antes do webhook (Pix): o app manda slug e transaction_nsu e o servidor confere
  const c2 = await call('POST', '/pagamento/criar', { oferta: 'p1', volta: 'http://127.0.0.1:8765/' }, ta);
  ip.pagos.set(c2.pedido, { transacao: 'tx-2', slug: 'slug-2', amount: 490 });
  const volta = await call('POST', '/pagamento/confirmar', { pedido: c2.pedido, transacao: 'tx-2', slug: 'slug-2' }, ta);
  ok(volta.pedido.status === 'creditado' && volta.perfil.dados.premiumPacks === premiumAntes + 7, 'volta do checkout confere e credita sem esperar o webhook');
  // valor diferente do pedido: não credita
  const c3 = await call('POST', '/pagamento/criar', { oferta: 'p1', volta: 'http://127.0.0.1:8765/' }, ta);
  ip.pagos.set(c3.pedido, { transacao: 'tx-3', slug: 'slug-3', amount: 100 });
  ok((await call('POST', '/pagamento/confirmar', { pedido: c3.pedido, transacao: 'tx-3', slug: 'slug-3' }, ta)).erro === 'valor', 'valor pago diferente do pedido → não credita');
  // limite do dia: 19,90 + 4,90 pagos + 4,90 aberto + 3 × 39,90 = 149,40; o 5º pedido de 39,90 passaria de R$ 200
  for (let i = 0; i < 3; i++) await call('POST', '/pagamento/criar', { oferta: 'p12', volta: 'http://127.0.0.1:8765/' }, ta);
  ok((await call('POST', '/pagamento/criar', { oferta: 'p12', volta: 'http://127.0.0.1:8765/' }, ta)).status === 200, 'dentro do limite de R$ 200 por dia');
  ok((await call('POST', '/pagamento/criar', { oferta: 'p12', volta: 'http://127.0.0.1:8765/' }, ta)).erro === 'limite-gasto', 'acima de R$ 200 no dia → recusado');
  const compras = await call('GET', '/pagamentos', null, ta);
  ok(compras.pedidos.length >= 6 && compras.pedidos.filter(p => p.status === 'creditado').length === 2, `lista de compras da conta (${compras.pedidos.length})`);
  // estorno (administrador)
  ok((await call('POST', `/admin/pedidos/${c1.pedido}/estornar`, {}, tb)).status === 403, 'estorno: só administrador');
  const est = await call('POST', `/admin/pedidos/${c1.pedido}/estornar`, {}, ta);
  ok(est.pedido.status === 'estornado' && est.retirado.premium === 6, 'estorno marca o pedido e tira os 6 pacotes');
  ok((await call('GET', '/eu', null, ta)).perfil.dados.premiumPacks === premiumAntes + 1, 'perfil sem os pacotes estornados');
  ok((await call('POST', '/pagamento/webhook', { order_nsu: c1.pedido, transaction_nsu: 'tx-1', invoice_slug: 'slug-1' }))._.status === 'estornado'
    && (await call('GET', '/eu', null, ta)).perfil.dados.premiumPacks === premiumAntes + 1, 'webhook depois do estorno não credita de novo');

  // ---------------- painel do administrador ----------------
  const kch = await chave('chefe@versatte.test', 'senha-do-chefe-123');
  const CH = await call('POST', '/auth/cadastro', { email: 'chefe@versatte.test', nome: 'Chefe', chave: kch, aceite: true }, null, { 'cf-connecting-ip': '10.0.1.1', 'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36' });
  ok(CH.usuario?.admin === true, 'e-mail da lista VERSATTE_ADMINS já nasce administrador');
  const tc = CH.token;
  ok((await call('GET', '/admin/resumo', null, tb)).status === 403, 'painel: conta comum → 403');
  const res0 = await call('GET', '/admin/resumo', null, tc);
  ok(res0.contas >= 3 && res0.dias?.length === 14 && res0.vendas30d > 0, `resumo: ${res0.contas} contas, 14 dias, vendas ${res0.vendas30d}`);
  const busca = await call('GET', '/admin/usuarios?busca=beto', null, tc);
  ok(busca.total === 1 && busca.itens[0].email === 'beto@x.com' && busca.itens[0].status === 'ativo', 'busca de contas por nome/e-mail');
  ok((await call('GET', '/admin/usuarios?filtro=admin', null, tc)).total === 3, 'filtro de administradores (Ana, Dani e Chefe)');
  const fichaB = await call('GET', `/admin/usuarios/${B.usuario.id}`, null, tc);
  ok(fichaB.usuario.nome === 'Beto' && fichaB.eventos.some(e => e.tipo === 'cadastro' && e.ip) && fichaB.eventos.some(e => e.tipo === 'troca_concluida'), 'ficha: cadastro com IP e troca concluída no histórico');
  const fichaC = await call('GET', `/admin/usuarios/${CH.usuario.id}`, null, tc);
  ok(fichaC.eventos[0]?.aparelho === 'Celular · Android · Chrome', 'aparelho resumido no acesso: ' + fichaC.eventos[0]?.aparelho);
  const evPac = await call('GET', '/admin/eventos?grupo=pacotes', null, tc);
  ok(evPac._.length > 0 && evPac._.every(e => ['pacote', 'loja_troca', 'compra_simulada', 'recompensa'].includes(e.tipo)) && evPac._.some(e => e.tipo === 'pacote' && e.detalhe.cartas?.length), 'atividade filtrada por pacotes (com as cartas)');
  const evAna = await call('GET', `/admin/eventos?usuario=${A.usuario.id}&grupo=debug`, null, tc);
  ok(evAna._.some(e => e.detalhe.acao === 'todas'), 'debug do admin fica registrado');
  const pag = await call('GET', `/admin/eventos?limite=3`, null, tc);
  const pag2 = await call('GET', `/admin/eventos?limite=3&antes=${pag._[2].id}`, null, tc);
  ok(pag._.length === 3 && pag2._.length === 3 && pag2._[0].id < pag._[2].id, 'paginação da atividade');
  await call('POST', '/auth/entrar', { email: 'beto@x.com', chave: await chave('beto@x.com', 'errada') }, null, { 'cf-connecting-ip': '10.0.1.2' });
  ok((await call('GET', '/admin/eventos?grupo=acessos', null, tc))._.some(e => e.tipo === 'login_falhou' && e.email === 'beto@x.com'), 'senha errada de conta existente fica registrada');

  // suspensão
  ok((await call('POST', `/admin/usuarios/${B.usuario.id}/situacao`, { status: 'suspenso', dias: 3 }, tc)).erro === 'motivo', 'suspender sem motivo → recusado');
  ok((await call('POST', `/admin/usuarios/${CH.usuario.id}/situacao`, { status: 'banido', motivo: 'x' }, tc)).erro === 'propria', 'não muda a própria conta');
  ok((await call('POST', `/admin/usuarios/${A.usuario.id}/situacao`, { status: 'banido', motivo: 'x' }, tc)).erro === 'alvo', 'não bane outro administrador');
  ok((await call('POST', `/admin/usuarios/${B.usuario.id}/situacao`, { status: 'suspenso', dias: 3, motivo: 'Teste' }, tb)).status === 403, 'conta comum não suspende ninguém');
  const sus = await call('POST', `/admin/usuarios/${B.usuario.id}/situacao`, { status: 'suspenso', dias: 3, motivo: 'Linguagem ofensiva no nome do clube' }, tc);
  ok(sus.status === 'suspenso' && Date.parse(sus.ate) > Date.now() + 2.9 * 86400000, 'Beto suspenso por 3 dias');
  // o servidor guarda a situação por 30 s na instância; o teste roda no mesmo processo, então a mudança vale na hora
  const bloq = await call('GET', '/eu', null, tb);
  ok(bloq.status === 403 && bloq.erro === 'suspenso' && /até .*Linguagem ofensiva/.test(bloq.mensagem), 'sessão aberta do Beto é barrada: ' + bloq.mensagem);
  const kb = await chave('beto@x.com', 'senha-do-beto-123');
  const ent = await call('POST', '/auth/entrar', { email: 'beto@x.com', chave: kb }, null, { 'cf-connecting-ip': '10.0.1.3' });
  ok(ent.status === 403 && ent.erro === 'suspenso', 'conta suspensa não entra');
  ok(!(await call('GET', '/jogadores', null, ta))._.some(j => j.id === B.usuario.id), 'conta suspensa some da lista de jogadores');
  ok((await call('GET', '/admin/usuarios?filtro=suspenso', null, tc)).total === 1, 'filtro de suspensas');
  // banimento e reativação
  const ban = await call('POST', `/admin/usuarios/${B.usuario.id}/situacao`, { status: 'banido', motivo: 'Fraude em trocas' }, tc);
  ok(ban.status === 'banido' && ban.ate === null, 'Beto banido');
  ok((await call('POST', '/auth/entrar', { email: 'beto@x.com', chave: kb }, null, { 'cf-connecting-ip': '10.0.1.3' })).erro === 'banido', 'conta banida não entra');
  ok((await call('POST', `/admin/usuarios/${B.usuario.id}/situacao`, { status: 'ativo', motivo: 'Recurso aceito' }, tc)).status === 'ativo', 'Beto reativado');
  ok((await call('POST', '/auth/entrar', { email: 'beto@x.com', chave: kb }, null, { 'cf-connecting-ip': '10.0.1.3' })).token, 'reativado entra de novo');
  const mod = await call('GET', `/admin/eventos?usuario=${B.usuario.id}&grupo=moderacao`, null, tc);
  ok(['reativada', 'login_bloqueado', 'banida', 'login_bloqueado', 'suspensa'].every(t => mod._.some(e => e.tipo === t)) && mod._.find(e => e.tipo === 'banida').detalhe.por_nome === 'Chefe', 'moderação registrada com quem aplicou');
  ok((await call('GET', '/admin/resumo', null, tc)).falhas24h >= 3, 'resumo conta falhas e bloqueios de entrada');

  // ---------------- modo beta tester ----------------
  // outra administradora, criada ANTES do beta (não vira beta tester): vai testar a regra dos prêmios
  const ko = await chave('outra@versatte.test', 'senha-da-outra-123');
  const OU = await call('POST', '/auth/cadastro', { email: 'outra@versatte.test', nome: 'Outra', chave: ko, aceite: true }, null, { 'cf-connecting-ip': '10.0.2.9' });
  const to = OU.token;
  const cfg0 = await call('GET', '/config');
  ok(cfg0.modo === 'normal' && Array.isArray(cfg0.periodos), 'modo da aplicação começa normal');
  ok((await call('POST', '/admin/modo', { modo: 'beta' }, tb)).status === 403, 'modo: só administrador troca');
  const lig = await call('POST', '/admin/modo', { modo: 'beta' }, tc);
  ok(lig.modo === 'beta' && lig.periodos.length === 1 && lig.periodos[0].ate === null && lig.por_nome === 'Chefe', 'Chefe liga o beta tester (abre um período)');
  ok((await fetch(API + '/config')).headers.get('x-versatte-modo') === 'beta', 'toda resposta leva o modo no cabeçalho');
  ok((await call('POST', '/admin/modo', { modo: 'beta' }, tc)).periodos.length === 1, 'ligar de novo não abre outro período');
  // conta nova no beta: já nasce beta tester, com boas-vindas em dobro
  const kz = await chave('zeca@x.com', 'senha-do-zeca-123');
  const Z = await call('POST', '/auth/cadastro', { email: 'zeca@x.com', nome: 'Zeca', chave: kz, aceite: true }, null, { 'cf-connecting-ip': '10.0.2.1' });
  const tz = Z.token;
  const euZ = await call('GET', '/eu', null, tz);
  ok(euZ.usuario.beta === true && euZ.modo.modo === 'beta' && euZ.pagamentos === false, 'conta criada no beta nasce beta tester (e sem pagamentos)');
  ok(euZ.perfil.dados.coins === 200, 'boas-vindas em dobro no beta: ' + euZ.perfil.dados.coins);
  ok((await call('POST', '/pacote/abrir', { colecao: 'mascotes', tipo: 'premium' }, tz)).erro === 'fora-do-beta', 'Mascotes fora do beta');
  ok((await call('POST', '/pacote/abrir', { colecao: 'juizo-final', tipo: 'premium' }, tz)).erro === 'fora-do-beta', 'DOOMSDAY fora do beta');
  ok((await call('POST', '/pagamento/criar', { oferta: 'p1' }, tz)).erro === 'beta', 'sem compra com dinheiro no beta');
  ok((await call('POST', '/loja/comprar', { oferta: 'p1' }, tz)).erro === 'beta', 'sem compra simulada no beta');
  ok((await call('POST', '/premio/resgatar', { premio: 'cl-25', cpf: '52998224725' }, tz)).erro === 'beta', 'sem prêmios no beta');
  const trB = await call('POST', '/loja/trocar', { tipo: 'premium' }, tz);
  ok(trB.perfil.dados.coins === 50 && trB.perfil.dados.premiumPacks === 2, 'premium por 150 moedas no beta (sobrou ' + trB.perfil.dados.coins + ')');
  const rw = await call('POST', '/recompensa', { moedas: 45, motivo: 'partida' }, tz);
  ok(rw.moedas === 90 && rw.bonus === 45 && !rw.limitado, 'partida rende em dobro: ' + rw.moedas + ' (bônus ' + rw.bonus + ')');
  const pk = await call('POST', '/pacote/abrir', { colecao: 'clubes', tipo: 'free' }, tz);
  ok(pk.cards?.length === 3 && pk.cards.every(c => c.uid.startsWith('clube-') || c.uid.startsWith('cl')), 'Escudos abre normalmente (sem carta bônus da DOOMSDAY)');
  // beta tester: marcar e desmarcar
  ok((await call('GET', '/admin/usuarios?filtro=beta', null, tc)).total === 1, 'filtro de beta testers (só o Zeca)');
  ok((await call('POST', `/admin/usuarios/${B.usuario.id}/beta`, { beta: true }, tb)).status === 403, 'conta comum não marca ninguém');
  const mb = await call('POST', `/admin/usuarios/${B.usuario.id}/beta`, { beta: true }, tc);
  ok(mb.beta === true && !!mb.beta_em, 'Chefe marca o Beto como beta tester');
  ok((await call('GET', '/eu', null, tb)).usuario.beta === true, 'Beto vê a marca na conta');
  const fB = await call('GET', `/admin/usuarios/${B.usuario.id}`, null, tc);
  ok(fB.usuario.beta && fB.eventos.some(e => e.tipo === 'beta_marcada' && e.detalhe.por_nome === 'Chefe'), 'marca registrada com quem marcou');
  ok((await call('GET', `/admin/eventos?usuario=${Z.usuario.id}&grupo=moderacao`, null, tc))._.some(e => e.tipo === 'beta_marcada' && e.detalhe.automatico), 'marca automática do Zeca registrada');
  const resB = await call('GET', '/admin/resumo', null, tc);
  ok(resB.modo.modo === 'beta' && resB.betas === 2, 'resumo mostra o modo e 2 contas beta tester');
  ok((await call('POST', `/admin/usuarios/${B.usuario.id}/beta`, { beta: false }, tc)).beta === false, 'Chefe tira a marca do Beto');
  // cartas conseguidas só no beta (Outra completa 30% de Escudos agora)
  await call('POST', '/debug', { acao: 'colecao', colecao: 'clubes', pct: 0.3 }, to);
  // de volta ao normal
  const nor = await call('POST', '/admin/modo', { modo: 'normal' }, tc);
  ok(nor.modo === 'normal' && nor.periodos.length === 1 && nor.periodos[0].ate >= nor.periodos[0].de, 'volta ao normal e fecha o período do beta');
  ok((await call('GET', '/admin/eventos?grupo=moderacao', null, tc))._.filter(e => e.tipo === 'modo').length === 2, 'as duas trocas de modo ficam registradas');
  const euZ2 = await call('GET', '/eu', null, tz);
  ok(euZ2.usuario.beta === true && euZ2.modo.modo === 'normal' && euZ2.pagamentos === true, 'no normal: Zeca segue beta tester e as compras voltam');
  const tr2 = await call('POST', '/loja/trocar', { tipo: 'basico' }, tz);
  ok(tr2.perfil.dados.coins === euZ2.perfil.dados.coins - 120, 'preço normal de volta (básico 120)');
  ok((await call('POST', '/pacote/abrir', { colecao: 'mascotes', tipo: 'premium' }, tz)).cards?.length === 4, 'Mascotes de volta no normal');
  const rw2 = await call('POST', '/recompensa', { moedas: 45, motivo: 'campeonato' }, tz);   // campeonato: sem o intervalo de 15 s entre partidas
  ok(rw2.moedas === 45 && !rw2.bonus, 'partida volta a render o normal');
  const pr1 = await call('POST', '/premio/resgatar', { premio: 'cl-25' }, to);
  ok(pr1.erro === 'premio-bloqueado', 'cartas conseguidas só no beta não contam para prêmio');
  await call('POST', '/debug', { acao: 'colecao', colecao: 'clubes', pct: 0.6 }, to);    // ~14 cartas novas, agora fora do beta
  const pr2 = await call('POST', '/premio/resgatar', { premio: 'cl-25' }, to);
  ok(/^VS-/.test(pr2.codigo || ''), 'cartas conseguidas fora do beta contam: ' + (pr2.codigo || pr2.mensagem));
} catch (e) { console.error(e); falhas++; }
srv.kill();
ipSrv.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : '\nAPI OK');
process.exit(falhas ? 1 : 0);
