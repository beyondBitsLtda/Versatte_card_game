// ============================================================
//  VERSATTE CARDS — dados da demonstração
//  Tudo que é "regra de negócio" (coleções, raridades, odds,
//  prêmios e atributos de jogo) fica aqui para ser ajustado
//  com a Versatte sem mexer no motor.
// ============================================================

import {
  SA_ELENCO, SA_RETRO, SA_ESCUDOS_HIST, SA_ESTADIOS_HIST, SA_MASCOTES,
  UCL_TEAMS as UCL_RAW, UCL_ESCUDOS, UCL_ESTADIOS, UCL_JOGADORES,
} from './colecoes2026.js';

export const RARITIES = {
  comum:    { id: 'comum',    label: 'Comum',      order: 0, color: '#C7D2E0', points: 5   },
  rara:     { id: 'rara',     label: 'Rara',       order: 1, color: '#33B5FF', points: 15  },
  muito:    { id: 'muito',    label: 'Muito rara', order: 2, color: '#B866FF', points: 40  },
  especial: { id: 'especial', label: 'Especial',   order: 3, color: '#FFC940', points: 100 },
};
export const RARITY_ORDER = ['comum', 'rara', 'muito', 'especial'];

// ------------------------------------------------------------
//  Pacotes e probabilidades (por carta)
// ------------------------------------------------------------
export const PACKS = {
  free: {
    id: 'free',
    label: 'Pacote diário',
    cards: 3,
    slots: [
      { comum: 0.70, rara: 0.24, muito: 0.05, especial: 0.01 },
      { comum: 0.70, rara: 0.24, muito: 0.05, especial: 0.01 },
      { comum: 0.70, rara: 0.24, muito: 0.05, especial: 0.01 },
    ],
    // chance de, sorteada a raridade, a carta vir entre as que o jogador JÁ TEM
    dupBias: 0.55,
    newBoost: 0,
    pity: null,
  },
  premium: {
    id: 'premium',
    label: 'Pacote premium',
    cards: 4,
    slots: [
      { comum: 0.60, rara: 0.28, muito: 0.10, especial: 0.02 },
      { comum: 0.60, rara: 0.28, muito: 0.10, especial: 0.02 },
      { comum: 0.60, rara: 0.28, muito: 0.10, especial: 0.02 },
      // 4ª carta garantida Rara ou melhor
      { comum: 0,    rara: 0.75, muito: 0.21, especial: 0.04 },
    ],
    dupBias: 0,
    // chance de, sorteada a raridade, a carta vir entre as que FALTAM
    newBoost: 0.15,
    // garantia: se N−1 pacotes premium seguidos vierem sem Especial, o N-ésimo traz uma (nunca mais de 14 seguidos sem)
    pity: { rarity: 'especial', after: 15 },
  },
  // ---- pacotes trocados por moedas
  basico: {
    id: 'basico',
    label: 'Pacote básico',
    cards: 3,
    slots: [
      { comum: 0.68, rara: 0.25, muito: 0.06, especial: 0.01 },
      { comum: 0.68, rara: 0.25, muito: 0.06, especial: 0.01 },
      { comum: 0.68, rara: 0.25, muito: 0.06, especial: 0.01 },
    ],
    dupBias: 0.25,
    newBoost: 0,
    pity: null,
  },
  lendario: {
    id: 'lendario',
    label: 'Pacote lendário',
    cards: 4,
    slots: [
      { comum: 0.40, rara: 0.40, muito: 0.16, especial: 0.04 },
      { comum: 0.40, rara: 0.40, muito: 0.16, especial: 0.04 },
      { comum: 0,    rara: 0.70, muito: 0.24, especial: 0.06 },
      // 4ª carta garantida Muito rara ou melhor
      { comum: 0,    rara: 0,    muito: 0.80, especial: 0.20 },
    ],
    dupBias: 0,
    newBoost: 0.30,
    pity: null,
  },
};
export const PACK_TYPES = ['premium', 'lendario', 'basico'];
export const PACK_STYLE = {
  free:     { badge: 'DIÁRIO · 3 CARTAS',   short: 'Diário' },
  basico:   { badge: 'BÁSICO · 3 CARTAS',   short: 'Básico' },
  premium:  { badge: 'PREMIUM · 4 CARTAS',  short: 'Premium' },
  lendario: { badge: 'LENDÁRIO · 4 CARTAS', short: 'Lendário' },
};

// O jogo é só para maiores de 18 anos (pacotes com cartas sorteadas: ECA Digital, Lei 15.211/2025, art. 20).
export const MIN_AGE = 18;

export const SHOP = {
  // compra com dinheiro (InfinitePay: Pix ou cartão). price em reais; o servidor cobra em centavos.
  offers: [
    { id: 'p1',  packs: 1,  price: 4.90,  label: '1 pacote',   tag: null },
    { id: 'p5',  packs: 5,  price: 19.90, label: '5 pacotes',  tag: 'Mais vendido', bonus: 1 },
    { id: 'p12', packs: 12, price: 39.90, label: '12 pacotes', tag: 'Melhor valor', bonus: 3 },
  ],
  limitPerDay: 200,   // gasto máximo por conta por dia (R$), contando links de pagamento abertos na última hora
  // troca de moedas por pacotes
  coinOffers: [
    { type: 'basico',   price: 120, desc: '3 cartas · menos repetidas que o diário' },
    { type: 'premium',  price: 300, desc: '4 cartas · a 4ª é Rara ou melhor' },
    { type: 'lendario', price: 900, desc: '4 cartas · a 4ª é Muito rara ou melhor' },
  ],
};

// ------------------------------------------------------------
//  Economia: moedas Versatte
//  Ganhas nas partidas do Modo Clube e com cartas repetidas
//  (RARITIES[x].points); trocadas por pacotes na Loja.
// ------------------------------------------------------------
export const COINS = {
  win: 30, draw: 12, loss: 5,      // por resultado
  goal: 4,                         // por gol marcado
  cleanSheet: 6,                   // não sofrer gol
  streak3: 40,                     // a cada 3 vitórias seguidas
  streak5Pack: 'basico',           // a cada 5 vitórias seguidas
  title: 200, titlePack: 'premium', vice: 80, third: 40, other: 15,
  friendly: 0.5,                   // amistoso rende metade
  welcome: 100,                    // bônus de cadastro
};

// ------------------------------------------------------------
//  Empréstimo do baralho (Modo Clube): cartas que o jogador não
//  tem podem ser usadas, sempre com desempenho reduzido.
// ------------------------------------------------------------
export const LOAN = {
  // Jogadores emprestados NÃO são escolhidos: o elenco reserva "vagas de
  // empréstimo" e, a cada partida, um jogador do baralho é SORTEADO para cada
  // vaga (titulares: da posição da vaga), com as chances abaixo.
  odds: { comum: 0.62, rara: 0.26, muito: 0.09, especial: 0.03 },
  player: 0.8,         // o sorteado rende 80% dos atributos
  crestMoral: -2,      // moral do escudo −2 (mínimo 0) e sem química
  stadium: 0.5,        // mando ×0,5
  mascot: 0.5,         // força da habilidade ×0,5
  maxPlayers: 3,       // no máximo 3 jogadores emprestados no elenco
};

// ============================================================
//  CLUBES (base de tudo: cores, estádio, mascote e força da IA)
//  pattern: solid | stripes | halves | sash | hoops | tri | band
//  power: força do time controlado pelo computador no Modo Clube
// ============================================================
export const TEAMS = [
  { id: 'fla', name: 'Flamengo', abbr: 'FLA', colors: ['#D3202A', '#121212'], pattern: 'hoops', power: 88,
    full: 'Clube de Regatas do Flamengo', city: 'Rio de Janeiro · RJ', founded: 1895, stadium: 'Maracanã', nickname: 'Mengão', mascot: 'Urubu',
    fact: 'Nasceu como clube de remo em 1895. O futebol só chegou em 1911, trazido por jogadores dissidentes do Fluminense.',
    highlight: 'Maior torcida do Brasil.' },
  { id: 'pal', name: 'Palmeiras', abbr: 'PAL', colors: ['#0B6B3A', '#FFFFFF'], pattern: 'solid', power: 87,
    full: 'Sociedade Esportiva Palmeiras', city: 'São Paulo · SP', founded: 1914, stadium: 'Allianz Parque', nickname: 'Verdão', mascot: 'Porco',
    fact: 'Fundado por imigrantes italianos como Palestra Itália, mudou de nome em 1942, durante a Segunda Guerra Mundial.',
    highlight: 'Maior campeão da história do Campeonato Brasileiro.' },
  { id: 'cor', name: 'Corinthians', abbr: 'COR', colors: ['#141414', '#FFFFFF'], pattern: 'band', power: 80,
    full: 'Sport Club Corinthians Paulista', city: 'São Paulo · SP', founded: 1910, stadium: 'Neo Química Arena', nickname: 'Timão', mascot: 'Mosqueteiro',
    fact: 'Fundado por operários no bairro do Bom Retiro, o nome homenageia o Corinthian FC, time inglês que excursionava pelo Brasil.',
    highlight: 'Bicampeão mundial de clubes (2000 e 2012).' },
  { id: 'sao', name: 'São Paulo', abbr: 'SAO', colors: ['#FFFFFF', '#E2231A', '#141414'], pattern: 'tri', power: 81,
    full: 'São Paulo Futebol Clube', city: 'São Paulo · SP', founded: 1930, stadium: 'MorumBIS', nickname: 'Tricolor Paulista', mascot: 'Santo Paulo',
    fact: 'O MorumBIS é um dos maiores estádios particulares do país e já recebeu jogos da Seleção e finais continentais.',
    highlight: 'Tricampeão mundial (1992, 1993 e 2005) e hexacampeão brasileiro.' },
  { id: 'san', name: 'Santos', abbr: 'SAN', colors: ['#FFFFFF', '#141414'], pattern: 'stripes', power: 75,
    full: 'Santos Futebol Clube', city: 'Santos · SP', founded: 1912, stadium: 'Vila Belmiro', nickname: 'Peixe', mascot: 'Baleia',
    fact: 'Na Vila Belmiro, Pelé construiu a lenda do "Santos de Pelé", bicampeão mundial em 1962 e 1963.',
    highlight: 'Clube que revelou Pelé, Robinho e Neymar.' },
  { id: 'bot', name: 'Botafogo', abbr: 'BOT', colors: ['#141414', '#FFFFFF'], pattern: 'stripes', power: 83,
    full: 'Botafogo de Futebol e Regatas', city: 'Rio de Janeiro · RJ', founded: 1904, stadium: 'Nilton Santos', nickname: 'Glorioso', mascot: 'Biriba',
    fact: 'A Estrela Solitária do escudo veio do clube de regatas, que tinha a Estrela d\'Alva como símbolo antes da fusão de 1942.',
    highlight: 'Conquistou Libertadores e Brasileirão no mesmo ano, em 2024.' },
  { id: 'cam', name: 'Atlético-MG', abbr: 'CAM', colors: ['#141414', '#FFFFFF'], pattern: 'stripes', power: 81,
    full: 'Clube Atlético Mineiro', city: 'Belo Horizonte · MG', founded: 1908, stadium: 'Arena MRV', nickname: 'Galo', mascot: 'Galo',
    fact: 'A Arena MRV, casa própria do Galo, foi inaugurada em 2023 e tem capacidade para mais de 40 mil torcedores.',
    highlight: 'Campeão da Libertadores em 2013 e brasileiro em 1971 e 2021.' },
  { id: 'cru', name: 'Cruzeiro', abbr: 'CRU', colors: ['#1A3F9C', '#FFFFFF'], pattern: 'solid', power: 82,
    full: 'Cruzeiro Esporte Clube', city: 'Belo Horizonte · MG', founded: 1921, stadium: 'Mineirão', nickname: 'Raposa', mascot: 'Raposa',
    fact: 'Também nasceu como Palestra Itália. As estrelas do escudo representam a constelação do Cruzeiro do Sul.',
    highlight: 'Conquistou a Tríplice Coroa em 2003: Mineiro, Copa do Brasil e Brasileiro.' },
  { id: 'gre', name: 'Grêmio', abbr: 'GRE', colors: ['#1D8FD6', '#141414', '#FFFFFF'], pattern: 'stripes', power: 78,
    full: 'Grêmio Foot-Ball Porto Alegrense', city: 'Porto Alegre · RS', founded: 1903, stadium: 'Arena do Grêmio', nickname: 'Imortal Tricolor', mascot: 'Mosqueteiro',
    fact: 'Foi campeão mundial em 1983 com dois gols de Renato Gaúcho na final contra o Hamburgo, em Tóquio.',
    highlight: 'Tricampeão da Libertadores (1983, 1995 e 2017).' },
  { id: 'int', name: 'Internacional', abbr: 'INT', colors: ['#D50E1C', '#FFFFFF'], pattern: 'solid', power: 79,
    full: 'Sport Club Internacional', city: 'Porto Alegre · RS', founded: 1909, stadium: 'Beira-Rio', nickname: 'Colorado', mascot: 'Saci',
    fact: 'É o único clube a conquistar o Campeonato Brasileiro de forma invicta, em 1979.',
    highlight: 'Campeão mundial em 2006, vencendo o Barcelona na final.' },
  { id: 'vas', name: 'Vasco', abbr: 'VAS', colors: ['#141414', '#FFFFFF', '#E2231A'], pattern: 'sash', power: 76,
    full: 'Club de Regatas Vasco da Gama', city: 'Rio de Janeiro · RJ', founded: 1898, stadium: 'São Januário', nickname: 'Gigante da Colina', mascot: 'Almirante',
    fact: 'Com a "Resposta Histórica" de 1924, recusou-se a excluir jogadores negros e operários do seu elenco.',
    highlight: 'São Januário foi erguido em 1927 com ajuda da própria torcida.' },
  { id: 'flu', name: 'Fluminense', abbr: 'FLU', colors: ['#8B1E3F', '#0E6B3B', '#FFFFFF'], pattern: 'tri', power: 79,
    full: 'Fluminense Football Club', city: 'Rio de Janeiro · RJ', founded: 1902, stadium: 'Maracanã', nickname: 'Tricolor', mascot: 'Cartola',
    fact: 'O apelido "Pó de Arroz" vem de 1914, quando um jogador teria entrado em campo com o rosto coberto de pó de arroz.',
    highlight: 'Campeão da Libertadores em 2023.' },
  { id: 'bah', name: 'Bahia', abbr: 'BAH', colors: ['#1C55B0', '#E3262E', '#FFFFFF'], pattern: 'tri', power: 78,
    full: 'Esporte Clube Bahia', city: 'Salvador · BA', founded: 1931, stadium: 'Arena Fonte Nova', nickname: 'Esquadrão de Aço', mascot: 'Herói Tricolor',
    fact: 'Foi o primeiro campeão brasileiro: venceu a Taça Brasil de 1959 derrotando o Santos de Pelé na final.',
    highlight: 'Bicampeão brasileiro (1959 e 1988).' },
  { id: 'rbb', name: 'Bragantino', abbr: 'RBB', colors: ['#FFFFFF', '#E4002B', '#0A1A3F'], pattern: 'band', power: 76,
    full: 'Red Bull Bragantino', city: 'Bragança Paulista · SP', founded: 1928, stadium: 'Nabi Abi Chedid', nickname: 'Massa Bruta', mascot: 'Touro',
    fact: 'Foi vice-campeão brasileiro em 1991 e, em 2019, passou a se chamar Red Bull Bragantino.',
    highlight: 'Vice-campeão da Copa Sul-Americana em 2021.' },
  { id: 'mir', name: 'Mirassol', abbr: 'MIR', colors: ['#F2C200', '#0B7A3B'], pattern: 'halves', power: 77,
    full: 'Mirassol Futebol Clube', city: 'Mirassol · SP', founded: 1925, stadium: 'José Maria de Campos Maia', nickname: 'Leão', mascot: 'Leão',
    fact: 'Estreou na Série A em 2025 e, logo de cara, garantiu uma vaga inédita na Libertadores de 2026.',
    highlight: 'Sensação do Brasileirão 2025 em sua primeira participação na elite.' },
  { id: 'vit', name: 'Vitória', abbr: 'VIT', colors: ['#D6111A', '#141414'], pattern: 'hoops', power: 72,
    full: 'Esporte Clube Vitória', city: 'Salvador · BA', founded: 1899, stadium: 'Barradão', nickname: 'Leão da Barra', mascot: 'Leão',
    fact: 'Um dos clubes mais antigos do Nordeste, chegou à final do Campeonato Brasileiro em 1993.',
    highlight: 'Revelou craques como Bebeto, Dida e Vampeta.' },
  { id: 'cfc', name: 'Coritiba', abbr: 'CFC', colors: ['#0B6B3A', '#FFFFFF'], pattern: 'band', power: 73,
    full: 'Coritiba Foot Ball Club', city: 'Curitiba · PR', founded: 1909, stadium: 'Couto Pereira', nickname: 'Coxa', mascot: 'Vovô Coxa',
    fact: 'Em 2011 entrou para o Guinness Book com uma sequência de 24 vitórias seguidas.',
    highlight: 'Campeão brasileiro em 1985 e campeão da Série B em 2025.' },
  { id: 'cap', name: 'Athletico-PR', abbr: 'CAP', colors: ['#D1121C', '#141414'], pattern: 'stripes', power: 74,
    full: 'Club Athletico Paranaense', city: 'Curitiba · PR', founded: 1924, stadium: 'Ligga Arena', nickname: 'Furacão', mascot: 'Furacão',
    fact: 'Sua arena tem teto retrátil e gramado sintético, algo raro entre os estádios do país.',
    highlight: 'Campeão brasileiro em 2001 e bicampeão da Sul-Americana (2018 e 2021).' },
  { id: 'cha', name: 'Chapecoense', abbr: 'CHA', colors: ['#0E8A3E', '#FFFFFF'], pattern: 'solid', power: 70,
    full: 'Associação Chapecoense de Futebol', city: 'Chapecó · SC', founded: 1973, stadium: 'Arena Condá', nickname: 'Verdão do Oeste', mascot: 'Índio Condá',
    fact: 'Campeã da Sul-Americana de 2016, título concedido após a tragédia aérea que comoveu o mundo do futebol.',
    highlight: 'Símbolo mundial de solidariedade e reconstrução.' },
  { id: 'rem', name: 'Remo', abbr: 'REM', colors: ['#0B2A63', '#FFFFFF'], pattern: 'solid', power: 70,
    full: 'Clube do Remo', city: 'Belém · PA', founded: 1905, stadium: 'Mangueirão', nickname: 'Leão Azul', mascot: 'Leão Azul',
    fact: 'Volta à Série A em 2026 após 32 anos e recoloca o futebol do Norte na elite depois de 21 anos.',
    highlight: 'Protagonista do Re-Pa, clássico com o Paysandu.' },
];
export const TEAM_BY_ID = Object.fromEntries(TEAMS.map(t => [t.id, t]));

// ------------------------------------------------------------
//  Atributos de jogo
// ------------------------------------------------------------
export const POSITIONS = {
  GOL: { label: 'Goleiro',  line: 'GOL' },
  ZAG: { label: 'Zagueiro', line: 'DEF' },
  LAT: { label: 'Lateral',  line: 'DEF' },
  VOL: { label: 'Volante',  line: 'MEI' },
  MEI: { label: 'Meia',     line: 'MEI' },
  ATA: { label: 'Atacante', line: 'ATA' },
};
// atributos: ATA (finalização), MEI (criação), DEF (marcação), GOL (defesa do goleiro)
const PROFILE = {
  GOL: { GOL: 3,   DEF: -28, MEI: -34, ATA: -48 },
  ZAG: { GOL: -55, DEF: 3,   MEI: -12, ATA: -22 },
  LAT: { GOL: -55, DEF: 0,   MEI: -5,  ATA: -11 },
  VOL: { GOL: -55, DEF: -3,  MEI: 1,   ATA: -13 },
  MEI: { GOL: -55, DEF: -18, MEI: 3,   ATA: -4  },
  ATA: { GOL: -55, DEF: -28, MEI: -8,  ATA: 3   },
};
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function playerAttrs(id, pos, ovr) {
  const out = {};
  for (const k of ['ATA', 'MEI', 'DEF', 'GOL']) {
    const jitter = (hash(id + k) % 7) - 3;
    out[k] = Math.max(8, Math.min(99, ovr + PROFILE[pos][k] + (k === POSITIONS[pos].line ? 0 : jitter)));
  }
  return out;
}

// bônus de jogo por raridade
export const CREST_MORAL = { comum: 0, rara: 1, muito: 2, especial: 3 };          // escudo: +moral em todas as linhas
export const STADIUM_BONUS = { comum: 2, rara: 3, muito: 4, especial: 6 };        // estádio: +mando (só em casa)
export const MASCOT_POWER = { comum: 2, rara: 4, muito: 6, especial: 8 };         // mascote oficial
export const HERO_POWER = { comum: 5, rara: 7, muito: 9, especial: 12 };          // personagem DOOMSDAY

export const ABILITIES = {
  ataque:  { label: 'Ataque',   desc: v => `+${v} no ataque do time` },
  muralha: { label: 'Muralha',  desc: v => `+${v} na defesa do time` },
  meio:    { label: 'Meio',     desc: v => `+${v} na criação de jogadas` },
  reflexo: { label: 'Reflexo',  desc: v => `+${v} para o goleiro` },
  torcida: { label: 'Torcida',  desc: v => `+${v} em tudo jogando em casa` },
  pressao: { label: 'Pressão',  desc: v => `+${v * 4}% de chances criadas nos últimos 15 minutos` },
  raca:    { label: 'Raça',     desc: v => `+${v * 5}% de chances criadas quando está perdendo` },
  contra:  { label: 'Contra-ataque', desc: v => `+${v}% de aproveitamento nas finalizações` },
  sorte:   { label: 'Sorte',    desc: v => `${(v * 1.5).toFixed(0)}% de chance de um gol adversário bater na trave` },
  caos:    { label: 'Caos',     desc: v => `-${v} no ataque e -${Math.round(v / 2)} na criação do adversário` },
};

// ============================================================
//  COLEÇÃO 1 — CLUBES
//  Todos os 20 clubes têm carta comum (escudo oficial);
//  raras, muito raras e especiais são edições especiais.
// ============================================================

/** Escudo histórico (raro para cima) a partir dos dados da pesquisa. */
function histCrest(t, e) {
  const ano = ((e.years || e.name || '').match(/\d{4}/) || [''])[0];
  return { ...t, id: e.id, team: t.id, rarity: e.rarity, edition: ano ? `Escudo ${ano}` : 'Escudo histórico', variant: 'retro',
    full: e.name || t.full, years: e.years, fact: e.fact || t.fact, highlight: `${e.name || 'Escudo histórico'}${e.years ? ` (${e.years})` : ''}.` };
}
const CLUB_CARDS = [
  ...TEAMS.map(t => ({ ...t, team: t.id, rarity: 'comum', edition: 'Escudo atual', variant: 'base' })),
  ...SA_ESCUDOS_HIST.filter(e => TEAM_BY_ID[e.team]).map(e => histCrest(TEAM_BY_ID[e.team], e)),
];

// ============================================================
//  COLEÇÃO 2 — JOGADORES
//  Comuns: atletas reais do elenco 2026 (um por clube)
//  Raras: ídolos · Muito raras: lendas · Especiais: versões Prime
// ============================================================
const COMMON_TIPS = {
  GOL: 'No Modo Clube, o atributo GOL do goleiro reduz a chance de o adversário marcar.',
  ZAG: 'Zagueiros sustentam a DEF do time; jogando fora da posição, rendem menos.',
  LAT: 'Laterais contam como defensores, mas ajudam na criação melhor que zagueiros.',
  VOL: 'Volantes equilibram: ajudam a criar (MEI) e a marcar (DEF).',
  MEI: 'Meias controlam a posse de bola: quem cria mais, ataca mais vezes.',
  ATA: 'Atacantes têm o maior peso na finalização (ATA) e no número de gols.',
};

const clampOvr = v => Math.max(55, Math.min(92, Math.round(Number(v) || 68)));
// rótulo atemporal das cartas do elenco (antes "Elenco 2026"); a edição 2027 entra como novas cartas
export const ELENCO_EDICAO = 'Elenco';
const ELENCO = SA_ELENCO.filter(p => TEAM_BY_ID[p.team]).map(p => p.kind === 'coach'
  ? { id: p.id, name: p.name, full: p.full, team: p.team, kind: 'coach', pos: 'TEC', shirt: null, nat: p.nat, rarity: 'comum', edition: ELENCO_EDICAO, era: 'Atual',
      highlight: p.highlight || `Técnico do ${TEAM_BY_ID[p.team].name}.`,
      fact: p.fact || 'Os técnicos completam o álbum do elenco.' }
  : { id: p.id, name: p.name, full: p.full, team: p.team, pos: POSITIONS[p.pos] ? p.pos : 'MEI', ovr: clampOvr(p.ovr), shirt: p.shirt ?? null, nat: p.nat,
      starter: p.starter, rarity: 'comum', edition: ELENCO_EDICAO, era: 'Atual',
      highlight: p.highlight || `Do elenco do ${TEAM_BY_ID[p.team].name}.`,
      fact: p.fact || COMMON_TIPS[POSITIONS[p.pos] ? p.pos : 'MEI'] });
const retroEdition = r => ({ rara: 'Ídolo', muito: 'Lenda', especial: 'Prime' }[r] || 'Ídolo');
const RETRO_EXTRA = SA_RETRO.filter(p => TEAM_BY_ID[p.team]).map(p => ({ ...p, pos: POSITIONS[p.pos] ? p.pos : 'MEI', ovr: clampOvr(p.ovr),
  edition: retroEdition(p.rarity), highlight: p.highlight || `Ídolo histórico do ${TEAM_BY_ID[p.team].name}.`, fact: p.fact || '' }));

const IDOLS = [
  // ---- goleiros
  { id: 'ceni', name: 'Rogério Ceni', team: 'sao', pos: 'GOL', ovr: 89, rarity: 'muito', shirt: 1, era: '1990–2015', full: 'Rogério Mücke Ceni',
    highlight: 'Goleiro com mais gols na história do futebol: 131.', fact: 'Disputou mais de 1.200 partidas pelo São Paulo, recorde de jogos por um mesmo clube.' },
  { id: 'marcos', name: 'Marcos', team: 'pal', pos: 'GOL', ovr: 87, rarity: 'muito', shirt: 12, era: '1992–2012', full: 'Marcos Roberto Silveira Reis',
    highlight: 'Pentacampeão mundial com a Seleção em 2002.', fact: 'Virou "São Marcos" com defesas decisivas no título da Libertadores de 1999.' },
  { id: 'victor', name: 'Victor', team: 'cam', pos: 'GOL', ovr: 82, rarity: 'rara', shirt: 1, era: '2012–2021', full: 'Victor Leandro Bagy',
    highlight: 'Campeão da Libertadores de 2013.', fact: 'Virou "São Victor" ao defender com o pé um pênalti no último lance das quartas de final da Libertadores de 2013.' },
  { id: 'castilho', name: 'Castilho', team: 'flu', pos: 'GOL', ovr: 80, rarity: 'rara', shirt: 1, era: '1947–1965', full: 'Carlos José Castilho',
    highlight: 'Um dos maiores goleiros da história do Fluminense.', fact: 'Conta-se que aceitou amputar a ponta de um dedo para voltar mais rápido aos jogos.' },
  // ---- zagueiros
  { id: 'figueroa', name: 'Figueroa', team: 'int', pos: 'ZAG', ovr: 88, rarity: 'muito', shirt: 3, era: '1971–1976', full: 'Elías Figueroa',
    highlight: 'Bicampeão brasileiro pelo Inter (1975 e 1976).', fact: 'O chileno marcou de cabeça o gol do título de 1975, eternizado como o "gol iluminado".' },
  { id: 'luis-pereira', name: 'Luís Pereira', team: 'pal', pos: 'ZAG', ovr: 81, rarity: 'rara', shirt: 3, era: '1968–1975', full: 'Luís Edmundo Pereira',
    highlight: 'Bicampeão brasileiro (1972 e 1973).', fact: 'Zagueiro elegante, defendeu a Seleção na Copa do Mundo de 1974.' },
  { id: 'lugano', name: 'Lugano', team: 'sao', pos: 'ZAG', ovr: 81, rarity: 'rara', shirt: 5, era: '2003–2017', full: 'Diego Lugano',
    highlight: 'Campeão da Libertadores e do Mundial em 2005.', fact: 'O capitão uruguaio de garra virou ídolo do São Paulo e, depois de parar, trabalhou como dirigente do clube.' },
  { id: 'gamarra', name: 'Gamarra', team: 'cor', pos: 'ZAG', ovr: 80, rarity: 'rara', shirt: 4, era: '1998', full: 'Carlos Gamarra',
    highlight: 'Campeão brasileiro de 1998 pelo Corinthians.', fact: 'O paraguaio ficou conhecido pelo jogo limpo e pelo posicionamento impecável.' },
  // ---- laterais
  { id: 'nilton-santos', name: 'Nilton Santos', team: 'bot', pos: 'LAT', ovr: 89, rarity: 'muito', shirt: 6, era: '1948–1964', full: 'Nilton dos Reis Santos',
    highlight: 'Bicampeão mundial (1958 e 1962).', fact: 'Chamado de "A Enciclopédia do Futebol", jogou a carreira toda no Botafogo e dá nome ao estádio do clube.' },
  { id: 'cafu', name: 'Cafu', team: 'sao', pos: 'LAT', ovr: 88, rarity: 'muito', shirt: 2, era: '1990–1994', full: 'Marcos Evangelista de Moraes',
    highlight: 'Único jogador a disputar três finais de Copa seguidas (1994, 1998 e 2002).', fact: 'Capitão do penta, levantou a taça em 2002 com "100% Jardim Irene" escrito na camisa.' },
  { id: 'leandro', name: 'Leandro', team: 'fla', pos: 'LAT', ovr: 83, rarity: 'rara', shirt: 2, era: '1978–1990', full: 'José Leandro de Souza Ferreira',
    highlight: 'Campeão mundial de clubes em 1981.', fact: 'Lateral-direito clássico, jogou a carreira inteira pelo Flamengo.' },
  { id: 'ruschel', name: 'Alan Ruschel', team: 'cha', pos: 'LAT', ovr: 78, rarity: 'rara', shirt: 6, era: '2016–2019', full: 'Alan Luciano Ruschel',
    highlight: 'Sobrevivente da tragédia de 2016.', fact: 'Voltou a jogar em 2017 e virou símbolo de superação e da reconstrução da Chape.' },
  // ---- volantes
  { id: 'falcao', name: 'Falcão', team: 'int', pos: 'VOL', ovr: 90, rarity: 'muito', shirt: 5, era: '1973–1980', full: 'Paulo Roberto Falcão',
    highlight: 'Tricampeão brasileiro pelo Inter (1975, 1976 e 1979).', fact: 'Na Itália ganhou o apelido de "Rei de Roma" ao levar a Roma ao título italiano de 1983.' },
  { id: 'mauro-silva', name: 'Mauro Silva', team: 'rbb', pos: 'VOL', ovr: 81, rarity: 'rara', shirt: 5, era: '1990–1992', full: 'Mauro da Silva Gomes',
    highlight: 'Tetracampeão mundial com a Seleção em 1994.', fact: 'Brilhou no Bragantino do início dos anos 90 antes de virar lenda do Deportivo La Coruña.' },
  { id: 'clodoaldo', name: 'Clodoaldo', team: 'san', pos: 'VOL', ovr: 82, rarity: 'rara', shirt: 5, era: '1966–1979', full: 'Clodoaldo Tavares de Santana',
    highlight: 'Campeão mundial em 1970.', fact: 'Na final da Copa de 1970, driblou quatro italianos no início da jogada do quarto gol do Brasil.' },
  // ---- meias
  { id: 'zico', name: 'Zico', team: 'fla', pos: 'MEI', ovr: 91, rarity: 'muito', shirt: 10, era: '1971–1989', full: 'Arthur Antunes Coimbra',
    highlight: 'Maior artilheiro da história do Flamengo.', fact: 'O "Galinho de Quintino" comandou o Flamengo no título mundial de 1981, contra o Liverpool, em Tóquio.' },
  { id: 'ademir', name: 'Ademir da Guia', team: 'pal', pos: 'MEI', ovr: 88, rarity: 'muito', shirt: 10, era: '1961–1977', full: 'Ademir da Guia',
    highlight: 'Jogador com mais partidas na história do Palmeiras.', fact: 'Apelidado de "Divino", é filho de Domingos da Guia, lenda da zaga brasileira.' },
  { id: 'socrates', name: 'Sócrates', team: 'cor', pos: 'MEI', ovr: 89, rarity: 'muito', shirt: 8, era: '1978–1984', full: 'Sócrates Brasileiro Sampaio de Souza Vieira de Oliveira',
    highlight: 'Líder da Democracia Corinthiana.', fact: 'Formado em Medicina, o "Doutor" ficou famoso pelos passes e gols de calcanhar.' },
  { id: 'rivellino', name: 'Rivellino', team: 'cor', pos: 'MEI', ovr: 88, rarity: 'muito', shirt: 10, era: '1965–1974', full: 'Roberto Rivellino',
    highlight: 'Campeão mundial em 1970.', fact: 'Eternizou o "elástico", drible que inspirou gerações de craques.' },
  { id: 'alex', name: 'Alex', team: 'cfc', pos: 'MEI', ovr: 83, rarity: 'rara', shirt: 10, era: '1995–2014', full: 'Alexsandro de Souza',
    highlight: 'Revelado pelo Coxa, onde também encerrou a carreira.', fact: 'Virou ídolo ainda no Palmeiras, no Cruzeiro da Tríplice Coroa e no Fenerbahçe, da Turquia.' },
  { id: 'bobo', name: 'Bobô', team: 'bah', pos: 'MEI', ovr: 80, rarity: 'rara', shirt: 8, era: '1985–1989', full: 'Raimundo Nonato Tavares da Silva',
    highlight: 'Craque do título brasileiro de 1988.', fact: 'Comandou o Bahia na decisão contra o Internacional que deu ao clube seu segundo Brasileirão.' },
  // ---- atacantes
  { id: 'pele', name: 'Pelé', team: 'san', pos: 'ATA', ovr: 91, rarity: 'muito', shirt: 10, era: '1956–1974', full: 'Edson Arantes do Nascimento',
    highlight: 'Único jogador tricampeão mundial (1958, 1962 e 1970).', fact: 'Marcou o milésimo gol da carreira em 1969, de pênalti, no Maracanã, contra o Vasco.' },
  { id: 'garrincha', name: 'Garrincha', team: 'bot', pos: 'ATA', ovr: 90, rarity: 'muito', shirt: 7, era: '1953–1965', full: 'Manoel Francisco dos Santos',
    highlight: 'Bicampeão mundial com a Seleção (1958 e 1962).', fact: 'Chamado de "Alegria do Povo" e "Anjo de Pernas Tortas", tinha uma perna mais curta que a outra.' },
  { id: 'dinamite', name: 'Roberto Dinamite', team: 'vas', pos: 'ATA', ovr: 88, rarity: 'muito', shirt: 10, era: '1971–1993', full: 'Carlos Roberto de Oliveira',
    highlight: 'Maior artilheiro da história do Campeonato Brasileiro.', fact: 'Depois de encerrar a carreira, também foi presidente do Vasco.' },
  { id: 'tostao', name: 'Tostão', team: 'cru', pos: 'ATA', ovr: 84, rarity: 'rara', shirt: 9, era: '1963–1972', full: 'Eduardo Gonçalves de Andrade',
    highlight: 'Campeão mundial em 1970 e maior artilheiro da história do Cruzeiro.', fact: 'Após encerrar a carreira cedo, formou-se em Medicina e virou colunista esportivo.' },
  { id: 'reinaldo', name: 'Reinaldo', team: 'cam', pos: 'ATA', ovr: 83, rarity: 'rara', shirt: 9, era: '1973–1985', full: 'José Reinaldo de Lima',
    highlight: 'Maior artilheiro da história do Atlético-MG.', fact: 'Comemorava os gols com o punho cerrado, gesto que virou símbolo de resistência nos anos 70.' },
  { id: 'renato', name: 'Renato Gaúcho', team: 'gre', pos: 'ATA', ovr: 83, rarity: 'rara', shirt: 7, era: '1980–1986', full: 'Renato Portaluppi',
    highlight: 'Dois gols na final do Mundial de 1983 contra o Hamburgo.', fact: 'Anos depois, como técnico, levou o Grêmio ao título da Libertadores de 2017.' },
  { id: 'fred', name: 'Fred', team: 'flu', pos: 'ATA', ovr: 82, rarity: 'rara', shirt: 9, era: '2009–2022', full: 'Frederico Chaves Guedes',
    highlight: 'Bicampeão brasileiro pelo Fluminense (2010 e 2012).', fact: 'Um dos maiores artilheiros da história do Flu, com quase 200 gols pelo clube.' },
  { id: 'bebeto', name: 'Bebeto', team: 'vit', pos: 'ATA', ovr: 83, rarity: 'rara', shirt: 7, era: '1982–1983', full: 'José Roberto Gama de Oliveira',
    highlight: 'Tetracampeão mundial com a Seleção em 1994.', fact: 'Revelado pelo Vitória, eternizou na Copa de 94 a comemoração "embalando o bebê".' },
  { id: 'sicupira', name: 'Sicupira', team: 'cap', pos: 'ATA', ovr: 79, rarity: 'rara', shirt: 9, era: '1965–1976', full: 'Barcímio Sicupira Júnior',
    highlight: 'Maior artilheiro da história do Athletico.', fact: 'Seus gols nos anos 60 e 70 fizeram dele a primeira grande lenda do Furacão.' },
  { id: 'alcino', name: 'Alcino', team: 'rem', pos: 'ATA', ovr: 78, rarity: 'rara', shirt: 9, era: '1970–1978', full: 'Alcino Neves dos Santos Filho',
    highlight: 'Considerado o maior ídolo da história do Remo.', fact: 'Tricampeão paraense (1973, 1974 e 1975), foi artilheiro nas três edições.' },
].map(p => ({ ...p, edition: p.rarity === 'muito' ? 'Lenda' : 'Ídolo' }));

const PRIMES = [
  { id: 'pele-prime', name: 'Pelé', team: 'san', pos: 'ATA', ovr: 97, shirt: 10, era: 'Prime 1970', full: 'Edson Arantes do Nascimento',
    highlight: 'O Rei do Futebol no auge, tricampeão mundial.', fact: 'Marcou mais de mil gols na carreira, contando amistosos.' },
  { id: 'zico-prime', name: 'Zico', team: 'fla', pos: 'MEI', ovr: 95, shirt: 10, era: 'Prime 1981', full: 'Arthur Antunes Coimbra',
    highlight: 'Campeão da Libertadores e do Mundial em 1981.', fact: 'Na final do Mundial contra o Liverpool, deu os passes para os três gols do Flamengo.' },
  { id: 'garrincha-prime', name: 'Garrincha', team: 'bot', pos: 'ATA', ovr: 95, shirt: 7, era: 'Prime 1962', full: 'Manoel Francisco dos Santos',
    highlight: 'Melhor jogador e um dos artilheiros da Copa de 1962.', fact: 'Com Pelé machucado, carregou o Brasil rumo ao bicampeonato mundial no Chile.' },
  { id: 'ronaldo-prime', name: 'Ronaldo', team: 'cru', pos: 'ATA', ovr: 96, shirt: 9, era: 'Prime 1994', full: 'Ronaldo Luís Nazário de Lima',
    highlight: 'Campeão mundial com a Seleção em 1994 e 2002.', fact: 'Revelado pelo Cruzeiro em 1993, aos 16 anos, antes de ganhar o mundo e o apelido de "Fenômeno".' },
  { id: 'romario-prime', name: 'Romário', team: 'vas', pos: 'ATA', ovr: 95, shirt: 11, era: 'Prime 1994', full: 'Romário de Souza Faria',
    highlight: 'Eleito o melhor jogador da Copa do Mundo de 1994.', fact: 'Comemorou o "milésimo gol" da carreira, pela sua contagem, pelo Vasco, em 2007.' },
].map(p => ({ ...p, rarity: 'especial', edition: 'Prime' }));

const PLAYER_CARDS = [...ELENCO, ...IDOLS, ...RETRO_EXTRA, ...PRIMES]
  .map(p => p.kind === 'coach' ? { ...p, person: p.id } : { ...p, person: p.id.replace(/-(prime|retro)$/, ''), attrs: playerAttrs(p.id, p.pos, p.ovr) });

// ============================================================
//  COLEÇÃO 3 — ESTÁDIOS
//  capacity: capacidade aproximada · mando: bônus jogando em casa (Modo Clube)
// ============================================================
/** Estádio histórico (raro para cima). */
function histStadium(t, s) {
  return { id: s.id, name: s.name, team: t.id, rarity: s.rarity, city: s.city || t.city, opened: s.opened, capacity: s.capacity || 20000,
    nickname: s.nickname || s.name, full: s.full || s.name, years: s.years, edition: 'Histórico',
    fact: s.fact || `Palco histórico do ${t.name}.`, highlight: s.highlight || `${s.name}${s.years ? ` (${s.years})` : ''}: casa histórica do ${t.name}.` };
}
const STADIUM_CARDS = [
  { id: 'maracana', name: 'Maracanã', team: 'fla', rarity: 'especial', city: 'Rio de Janeiro · RJ', opened: 1950, capacity: 78000, nickname: 'Templo do Futebol',
    full: 'Estádio Jornalista Mário Filho', fact: 'Recebeu duas finais de Copa do Mundo: em 1950 e em 2014.', highlight: 'Casa de Flamengo e Fluminense.' },
  { id: 'mineirao', name: 'Mineirão', team: 'cru', rarity: 'muito', city: 'Belo Horizonte · MG', opened: 1965, capacity: 62000, nickname: 'Gigante da Pampulha',
    full: 'Estádio Governador Magalhães Pinto', fact: 'Foi palco da semifinal da Copa de 2014 entre Brasil e Alemanha.', highlight: 'Casa do Cruzeiro.' },
  { id: 'morumbis', name: 'MorumBIS', team: 'sao', rarity: 'muito', city: 'São Paulo · SP', opened: 1960, capacity: 66000, nickname: 'Morumbi',
    full: 'Estádio Cícero Pompeu de Toledo', fact: 'O nome MorumBIS vem de um acordo de naming rights fechado em 2024.', highlight: 'Casa do São Paulo.' },
  { id: 'arena-mrv', name: 'Arena MRV', team: 'cam', rarity: 'muito', city: 'Belo Horizonte · MG', opened: 2023, capacity: 46000, nickname: 'Casa do Galo',
    full: 'Arena MRV', fact: 'Primeira casa própria do Atlético-MG, inaugurada em 2023.', highlight: 'Casa do Atlético-MG.' },
  { id: 'allianz', name: 'Allianz Parque', team: 'pal', rarity: 'rara', city: 'São Paulo · SP', opened: 2014, capacity: 43000, nickname: 'Arena do Verdão',
    full: 'Allianz Parque', fact: 'Construído no lugar do antigo Palestra Itália, é também uma das casas de shows mais movimentadas do país.', highlight: 'Casa do Palmeiras.' },
  { id: 'neo-quimica', name: 'Neo Química Arena', team: 'cor', rarity: 'rara', city: 'São Paulo · SP', opened: 2014, capacity: 47000, nickname: 'Arena do Timão',
    full: 'Neo Química Arena', fact: 'Recebeu o jogo de abertura da Copa do Mundo de 2014.', highlight: 'Casa do Corinthians.' },
  { id: 'beira-rio', name: 'Beira-Rio', team: 'int', rarity: 'rara', city: 'Porto Alegre · RS', opened: 1969, capacity: 50000, nickname: 'Gigante da Beira-Rio',
    full: 'Estádio José Pinheiro Borda', fact: 'Erguido às margens do Guaíba, em parte com doações de material feitas pela torcida.', highlight: 'Casa do Internacional.' },
  { id: 'arena-gremio', name: 'Arena do Grêmio', team: 'gre', rarity: 'rara', city: 'Porto Alegre · RS', opened: 2012, capacity: 55000, nickname: 'Arena',
    full: 'Arena do Grêmio', fact: 'Inaugurada em 2012, substituiu o lendário Estádio Olímpico.', highlight: 'Casa do Grêmio.' },
  { id: 'fonte-nova', name: 'Arena Fonte Nova', team: 'bah', rarity: 'rara', city: 'Salvador · BA', opened: 2013, capacity: 48000, nickname: 'Fonte Nova',
    full: 'Arena Fonte Nova', fact: 'Reconstruída para a Copa de 2014 no mesmo local da antiga Fonte Nova, de 1951.', highlight: 'Casa do Bahia.' },
  { id: 'nilton-santos', name: 'Nilton Santos', team: 'bot', rarity: 'rara', city: 'Rio de Janeiro · RJ', opened: 2007, capacity: 44000, nickname: 'Engenhão',
    full: 'Estádio Nilton Santos', fact: 'Construído para o Pan-Americano de 2007, foi sede do atletismo na Olimpíada Rio 2016.', highlight: 'Casa do Botafogo.' },
  { id: 'sao-januario', name: 'São Januário', team: 'vas', rarity: 'rara', city: 'Rio de Janeiro · RJ', opened: 1927, capacity: 21000, nickname: 'Colina Histórica',
    full: 'Estádio Vasco da Gama', fact: 'Quando foi inaugurado, em 1927, era o maior estádio do Brasil.', highlight: 'Casa do Vasco.' },
  { id: 'vila-belmiro', name: 'Vila Belmiro', team: 'san', rarity: 'rara', city: 'Santos · SP', opened: 1916, capacity: 16000, nickname: 'Vila Mais Famosa do Mundo',
    full: 'Estádio Urbano Caldeira', fact: 'Pequena e pulsante: ali Pelé, Robinho e Neymar começaram a brilhar.', highlight: 'Casa do Santos.' },
  { id: 'ligga-arena', name: 'Ligga Arena', team: 'cap', rarity: 'rara', city: 'Curitiba · PR', opened: 1999, capacity: 42000, nickname: 'Arena da Baixada',
    full: 'Estádio Joaquim Américo Guimarães', fact: 'Tem teto retrátil e gramado sintético, e foi sede da Copa do Mundo de 2014.', highlight: 'Casa do Athletico.' },
  { id: 'barradao', name: 'Barradão', team: 'vit', rarity: 'comum', city: 'Salvador · BA', opened: 1986, capacity: 30000, nickname: 'Toca do Leão',
    full: 'Estádio Manoel Barradas', fact: 'O nome oficial homenageia Manoel Barradas, dirigente histórico do clube.', highlight: 'Casa do Vitória.' },
  { id: 'couto-pereira', name: 'Couto Pereira', team: 'cfc', rarity: 'comum', city: 'Curitiba · PR', opened: 1932, capacity: 40000, nickname: 'Alto da Glória',
    full: 'Estádio Major Antônio Couto Pereira', fact: 'Inaugurado em 1932, é um dos estádios mais antigos em uso na elite.', highlight: 'Casa do Coritiba.' },
  { id: 'arena-conda', name: 'Arena Condá', team: 'cha', rarity: 'comum', city: 'Chapecó · SC', opened: 1976, capacity: 20000, nickname: 'Condá',
    full: 'Arena Condá', fact: 'Recebeu milhares de pessoas na homenagem às vítimas da tragédia de 2016.', highlight: 'Casa da Chapecoense.' },
  { id: 'nabi-abi-chedid', name: 'Nabi Abi Chedid', team: 'rbb', rarity: 'comum', city: 'Bragança Paulista · SP', opened: 1949, capacity: 15000, nickname: 'Nabizão',
    full: 'Estádio Nabi Abi Chedid', fact: 'Leva o nome de um ex-presidente do Bragantino que também foi deputado.', highlight: 'Casa do Bragantino.' },
  { id: 'maiao', name: 'Maião', team: 'mir', rarity: 'comum', city: 'Mirassol · SP', opened: null, capacity: 15000, nickname: 'Maião',
    full: 'Estádio José Maria de Campos Maia', fact: 'Pequeno e acolhedor, viu o Mirassol chegar à elite e à Libertadores.', highlight: 'Casa do Mirassol.' },
  { id: 'mangueirao', name: 'Mangueirão', team: 'rem', rarity: 'comum', city: 'Belém · PA', opened: 1978, capacity: 50000, nickname: 'Mangueirão',
    full: 'Estádio Olímpico do Pará', fact: 'Reformado recentemente, recebe os grandes jogos do Remo e o clássico Re-Pa.', highlight: 'Palco dos grandes jogos do Remo.' },
].map(s => ({ ...s, rarity: 'comum', edition: 'Estádio' }))
  .concat(SA_ESTADIOS_HIST.filter(s => TEAM_BY_ID[s.team]).map(s => histStadium(TEAM_BY_ID[s.team], s)))
  .map(s => ({ ...s, mando: STADIUM_BONUS[s.rarity] + (s.capacity >= 60000 ? 1 : 0) }));

// ============================================================
//  COLEÇÃO 4 — MASCOTES (oficiais e versões especiais)
//  emoji: arte provisória até entrar o PNG · ability: efeito no Modo Clube
// ============================================================
const MASCOT_BASE = {
  fla: { name: 'Urubu', emoji: '🦅', ability: 'pressao', fact: 'O urubu virou símbolo rubro-negro nos anos 60, quando torcedores soltaram uma ave no Maracanã durante um Fla-Flu.' },
  pal: { name: 'Porco', emoji: '🐷', ability: 'muralha', fact: 'O apelido, antes uma provocação dos rivais, foi assumido com orgulho pela torcida em 1986.' },
  cor: { name: 'Mosqueteiro Alvinegro', emoji: '⚔️', ability: 'raca', fact: 'O mosqueteiro representa a coragem do "um por todos, todos por um" da Fiel.' },
  sao: { name: 'Santo Paulo', emoji: '😇', ability: 'reflexo', fact: 'Inspirado no apóstolo Paulo, que dá nome à cidade e ao clube.' },
  san: { name: 'Baleia', emoji: '🐋', ability: 'meio', fact: 'Chamado de "Peixe" pelos rivais, o Santos abraçou o mar e adotou a baleia como mascote.' },
  bot: { name: 'Biriba', emoji: '🐕', ability: 'sorte', fact: 'O cachorro Biriba virou amuleto do Botafogo campeão carioca de 1948.' },
  cam: { name: 'Galo', emoji: '🐓', ability: 'ataque', fact: 'Criado pelo cartunista Mangabeira, o Galo virou o grito de guerra da torcida: "Galo!".' },
  cru: { name: 'Raposa', emoji: '🦊', ability: 'contra', fact: 'Também desenhada por Mangabeira, a raposa simboliza a astúcia celeste.' },
  gre: { name: 'Mosqueteiro Tricolor', emoji: '🤺', ability: 'raca', fact: 'Inspirado nos Três Mosqueteiros, representa a garra do "Imortal".' },
  int: { name: 'Saci', emoji: '🌀', ability: 'meio', fact: 'Personagem do folclore brasileiro, o Saci de gorro vermelho é o mascote colorado.' },
  vas: { name: 'Almirante', emoji: '⚓', ability: 'muralha', fact: 'Homenagem ao navegador português Vasco da Gama, que dá nome ao clube.' },
  flu: { name: 'Cartola', emoji: '🎩', ability: 'meio', fact: 'A cartola remete ao início elegante do clube, fundado em 1902.' },
  bah: { name: 'Herói Tricolor', emoji: '🦸', ability: 'ataque', fact: 'Um herói de capa para o "Esquadrão de Aço".' },
  rbb: { name: 'Touro', emoji: '🐂', ability: 'ataque', fact: 'O touro chegou com a parceria de 2019 e combina com o apelido "Massa Bruta".' },
  mir: { name: 'Leão Caipira', emoji: '🦁', ability: 'torcida', fact: 'O Leão do interior paulista rugiu alto na estreia na elite, em 2025.' },
  vit: { name: 'Leão da Barra', emoji: '🦁', ability: 'torcida', fact: 'O Leão da Barra ruge forte no Barradão.' },
  cfc: { name: 'Vovô Coxa', emoji: '👴', ability: 'reflexo', fact: 'O "Vovô" lembra que o Coritiba, de 1909, é um dos clubes mais antigos do Paraná.' },
  cap: { name: 'Furacão', emoji: '🌪️', ability: 'pressao', fact: 'O apelido nasceu com o time arrasador de 1949.' },
  cha: { name: 'Índio Condá', emoji: '🏹', ability: 'raca', fact: 'Homenagem ao cacique Condá, liderança kaingang da região de Chapecó.' },
  rem: { name: 'Leão Azul', emoji: '🦁', ability: 'torcida', fact: 'O Remo é o "Leão Azul" da Amazônia; o rival Paysandu é o "Papão".' },
};
for (const m of SA_MASCOTES) {
  const b = MASCOT_BASE[m.team];
  if (b && m.name) Object.assign(b, { name: m.name, fact: m.fact || b.fact, highlight: m.highlight || undefined });
}
const MASCOT_EDITIONS = [
  { team: 'fla', rarity: 'rara', edition: 'Neon' },
  { team: 'cam', rarity: 'rara', edition: 'Neon' },
  { team: 'cru', rarity: 'rara', edition: 'Neon' },
  { team: 'pal', rarity: 'rara', edition: 'Neon' },
  { team: 'cor', rarity: 'muito', edition: 'Lendário' },
  { team: 'int', rarity: 'muito', edition: 'Lendário' },
  { team: 'san', rarity: 'muito', edition: 'Lendário' },
  { team: 'fla', rarity: 'especial', edition: 'Supremo' },
  { team: 'pal', rarity: 'especial', edition: 'Supremo' },
];
const MASCOT_CARDS = [
  ...TEAMS.map(t => ({ ...MASCOT_BASE[t.id], id: t.id, team: t.id, rarity: 'comum', edition: 'Oficial' })),
  ...MASCOT_EDITIONS.map(e => {
    const b = MASCOT_BASE[e.team];
    const suffix = { Neon: 'neon', Lendário: 'lendario', Supremo: 'supremo' }[e.edition];
    const label = e.edition === 'Lendário' && e.team === 'san' ? 'Lendária' : e.edition;
    return { ...b, ...e, id: `${e.team}-${suffix}`, name: `${b.name} ${label}`,
      fact: `Versão ${e.edition.toLowerCase()} do mascote. ${b.fact}` };
  }),
].map(m => ({ ...m, power: MASCOT_POWER[m.rarity] }));

// ============================================================
//  COLEÇÃO 5 — DOOMSDAY (especial, só premium)
//  Os mascotes da Série A viram personagens da Marvel, com nome de
//  trocadilho (mascote + personagem; o nome real fica em `character`):
//  o Urubu é o Urubu von Doom (Doutor Destino), a maior ameaça;
//  Raposão e Galo (Senhor Raposástico e Galoverine) lideram os heróis.
//  ATENÇÃO: nomes de personagens Marvel são marcas da Marvel/Disney.
//  Só para protótipo — não publicar com venda de pacotes sem licença.
//  (id interno 'juizo-final' e prefixo 'jf' mantidos: progresso,
//  prêmios e cartas já guardados continuam valendo)
// ============================================================
const HERO_CARDS = [
  // ---- as mais raras: o vilão supremo e os dois líderes dos heróis
  { id: 'doutor-destino', name: 'Urubu von Doom', character: 'Doutor Destino', team: 'fla', mascot: 'Urubu', rarity: 'especial', emoji: '🦅', ability: 'caos', role: 'Vilão supremo', villain: true,
    highlight: 'A maior ameaça da coleção: todos os outros heróis se unem para detê-lo.', fact: 'A estética sombria do Urubu combina com o manto e a armadura de Victor Von Doom.' },
  { id: 'senhor-fantastico', name: 'Senhor Raposástico', character: 'Senhor Fantástico', team: 'cru', mascot: 'Raposão', rarity: 'especial', emoji: '🦊', ability: 'meio', role: 'Líder dos heróis',
    highlight: 'O grande estrategista e rival direto do Urubu von Doom.', fact: 'A astúcia da Raposa e o uniforme azul clássico fazem de Reed Richards o contraponto moral do vilão.' },
  { id: 'wolverine', name: 'Galoverine', character: 'Wolverine', team: 'cam', mascot: 'Galo Doido', rarity: 'especial', emoji: '🐓', ability: 'raca', role: 'Linha de frente',
    highlight: 'O herói mais feroz e imprevisível da batalha final.', fact: 'Como o Galo, Logan não foge de briga, tem garras afiadas e é o motor de raça dos heróis.' },
  // ---- muito raras
  { id: 'hulk', name: 'Incrível Porcão', character: 'Hulk', team: 'pal', mascot: 'Porco', rarity: 'muito', emoji: '🐷', ability: 'ataque', role: 'Força bruta',
    highlight: 'Força verde imparável que esmaga as linhas inimigas.', fact: 'O Porco encarna a potência física de Bruce Banner; o Periquito traz a agilidade.' },
  { id: 'homem-aranha', name: 'Homem-Biriba', character: 'Homem-Aranha', team: 'bot', mascot: 'Biriba', rarity: 'muito', emoji: '🕷️', ability: 'contra', role: 'Herói ágil',
    highlight: 'Sempre subestimado pelos vilões, mas decisivo nos momentos críticos.', fact: 'Ágil e carismático como o Biriba e o Manequinho, Peter Parker decide a batalha.' },
  { id: 'capitao-america', name: 'Capitão Mosquetérica', character: 'Capitão América', team: 'cor', mascot: 'Mosqueteiro', rarity: 'muito', emoji: '🛡️', ability: 'muralha', role: 'Capitão',
    highlight: 'Símbolo de resistência e liderança popular.', fact: 'Sam Wilson luta com escudo e lâmina até o fim, como o Mosqueteiro corintiano.' },
  { id: 'thor', name: 'Thorreirinho', character: 'Thor', team: 'flu', mascot: 'Guerreirinho', rarity: 'muito', emoji: '⚡', ability: 'pressao', role: 'Guerreiro nobre',
    highlight: 'Traz o poder dos trovões para o campo de batalha.', fact: 'O guerreiro de armadura clássica, ligado à realeza e à tradição, como o Guerreirinho tricolor.' },
  // ---- raras
  { id: 'doutor-estranho', name: 'Santo Estranho', character: 'Doutor Estranho', team: 'sao', mascot: 'Santo Paulo', rarity: 'rara', emoji: '🔮', ability: 'sorte', role: 'Mago supremo',
    highlight: 'Mestre das artes místicas que guarda o equilíbrio do multiverso.', fact: 'A figura sábia de barba branca e manto lembra o Santo Paulo, que abre portais para o tricolor.' },
  { id: 'magneto', name: 'Magnetovô', character: 'Magneto', team: 'cfc', mascot: 'Vovô Coxa', rarity: 'rara', emoji: '🧲', ability: 'caos', role: 'Vilão', villain: true,
    highlight: 'Mestre estrategista que manipula o campo de batalha a seu favor.', fact: 'Veterano de cabelos brancos e aura imponente, como o Vovô Coxa do clube de 1909.' },
  { id: 'pantera-negra', name: 'Pantera da Barra', character: 'Pantera Negra', team: 'vit', mascot: 'Leão da Barra', rarity: 'rara', emoji: '🐆', ability: 'torcida', role: 'Realeza',
    highlight: 'Velocidade letal, garras de vibranium e proteção ancestral do território.', fact: 'Realeza felina que defende sua casa, como o Leão da Barra no Barradão.' },
  { id: 'namor', name: 'Namirante', character: 'Namor', team: 'vas', mascot: 'Almirante', rarity: 'rara', emoji: '🔱', ability: 'muralha', role: 'Anti-herói',
    highlight: 'O soberano dos mares que luta para proteger seu reino.', fact: 'Comandante naval orgulhoso, como o Almirante que homenageia Vasco da Gama.' },
  { id: 'soldado-invernal', name: 'Mosqueteiro Invernal', character: 'Soldado Invernal', team: 'gre', mascot: 'Mosqueteiro', rarity: 'rara', emoji: '🦾', ability: 'contra', role: 'Anti-herói',
    highlight: 'Combatente implacável, frio e tático, com armamento pesado.', fact: 'Bucky Barnes veste tons escuros e azulados, como o Mosqueteiro gremista.' },
  { id: 'surfista-prateado', name: 'Baleia Prateada', character: 'Surfista Prateado', team: 'san', mascot: 'Baleia', rarity: 'rara', emoji: '🏄', ability: 'pressao', role: 'Arauto cósmico',
    highlight: 'Cruza os céus anunciando a chegada de ameaças maiores.', fact: 'Surfa entre o mar e as estrelas, como a Baleia santista.' },
  // ---- comuns
  { id: 'noturno', name: 'Saciturno', character: 'Noturno', team: 'int', mascot: 'Saci', rarity: 'comum', emoji: '🌀', ability: 'sorte', role: 'Teleportador',
    highlight: 'Some numa nuvem de fumaça vermelha para confundir os inimigos.', fact: 'Kurt Wagner é travesso e ágil como o Saci de gorro vermelho.' },
  { id: 'ciclope', name: 'Ciclope Tricolor', character: 'Ciclope', team: 'bah', mascot: 'Super-Homem Tricolor', rarity: 'comum', emoji: '🕶️', ability: 'meio', role: 'Comandante',
    highlight: 'Comandante tático dos mutantes em campo.', fact: 'Scott Summers veste azul e dispara rajadas vermelhas de precisão, as cores do Esquadrão de Aço.' },
  { id: 'tocha-humana', name: 'Tocha Furacana', character: 'Tocha Humana', team: 'cap', mascot: 'Furacão', rarity: 'comum', emoji: '🔥', ability: 'pressao', role: 'Velocista',
    highlight: 'Pura energia em alta velocidade, criando redemoinhos de fogo pelo céu.', fact: 'Johnny Storm transforma o Furacão rubro-negro em chamas.' },
  { id: 'capita-marvel', name: 'Leoa Marvel', character: 'Capitã Marvel', team: 'rem', mascot: 'Leão Azul', rarity: 'comum', emoji: '⭐', ability: 'ataque', role: 'Força cósmica',
    highlight: 'Força cósmica radiante capaz de atravessar naves inteiras.', fact: 'Carol Danvers dá ao Leão Azul da Amazônia um poder vindo das estrelas.' },
  { id: 'coisa', name: 'Coisa Loka', character: 'Coisa', team: 'rbb', mascot: 'Toro Loko', rarity: 'comum', emoji: '🪨', ability: 'muralha', role: 'Muralha',
    highlight: 'A muralha de pedra inabalável do Quarteto Fantástico.', fact: 'Ben Grimm é pura força de impacto, como o Toro Loko do Massa Bruta.' },
  { id: 'gaviao-arqueiro', name: 'Gavião Condá', character: 'Gavião Arqueiro', team: 'cha', mascot: 'Índio Condá', rarity: 'comum', emoji: '🏹', ability: 'contra', role: 'Atirador',
    highlight: 'Precisão cirúrgica à distância para apoiar os aliados.', fact: 'O arco do Índio Condá vira a arma de Clint Barton.' },
  { id: 'dentes-de-sabre', name: 'Dentes-de-Caipira', character: 'Dentes-de-Sabre', team: 'mir', mascot: 'Leão Caipira', rarity: 'comum', emoji: '🐯', ability: 'ataque', role: 'Vilão', villain: true,
    highlight: 'Predador feroz, rival direto do Galoverine nas cenas mais brutais.', fact: 'Um felino amarelo e implacável, como o Leão Caipira de Mirassol.' },
].map(h => ({ ...h, edition: h.role, hero: true, power: HERO_POWER[h.rarity] }));

/** Cartas da versão Juízo Final → personagem do mesmo clube (o vilão Série Z vira o Doutor Destino). */
export const LEGACY_UIDS = {
  'jf-doutor-rebaixamento': 'jf-doutor-destino', 'jf-urubu-infinito': 'jf-doutor-destino', 'jf-galo-trovao': 'jf-wolverine',
  'jf-raposa-sombria': 'jf-senhor-fantastico', 'jf-porco-blindado': 'jf-hulk', 'jf-saci-mistico': 'jf-noturno',
  'jf-mosqueteiro-escudo': 'jf-capitao-america', 'jf-leao-colossal': 'jf-capita-marvel', 'jf-baleia-tsunami': 'jf-surfista-prateado',
  'jf-almirante-tempestade': 'jf-namor', 'jf-furacao-veloz': 'jf-tocha-humana', 'jf-touro-implacavel': 'jf-coisa',
};

// ============================================================
//  CHAMPIONS LEAGUE 2026/27 — clubes, jogadores e estádios
//  Comuns: escudos, craques e estádios atuais · Raras+: escudos e estádios
//  históricos e lendas retrô de cada clube.
// ============================================================
const HEX = /^#[0-9a-f]{6}$/i;
const PATTERNS = ['solid', 'stripes', 'halves', 'sash', 'hoops', 'tri', 'band'];
export const UCL_TEAMS = UCL_RAW.filter(t => t.team && t.name).map(t => {
  const colors = (t.colors || []).filter(c => HEX.test(c));
  return { id: t.team, name: t.name, abbr: String(t.abbr || t.team).toUpperCase().slice(0, 3), colors: colors.length >= 2 ? colors : ['#0A1A4F', '#FFFFFF'],
    pattern: PATTERNS.includes(t.pattern) ? t.pattern : 'solid', full: t.full || t.name, city: t.city || t.country || '', country: t.country,
    founded: t.founded, stadium: t.stadium, nickname: t.nickname || t.name, fact: t.fact || '', highlight: t.highlight || `Na fase de liga da Champions 2026/27.`, power: 82 };
});
export const UCL_TEAM_BY_ID = Object.fromEntries(UCL_TEAMS.map(t => [t.id, t]));

const UCL_CLUB_CARDS = UCL_ESCUDOS.filter(e => UCL_TEAM_BY_ID[e.team]).map(e => e.hist
  ? histCrest(UCL_TEAM_BY_ID[e.team], e)
  : { ...UCL_TEAM_BY_ID[e.team], id: e.team, team: e.team, rarity: 'comum', edition: 'Escudo atual', variant: 'base' });

const UCL_PLAYER_CARDS = UCL_JOGADORES.filter(p => UCL_TEAM_BY_ID[p.team] && POSITIONS[p.pos]).map(p => {
  const t = UCL_TEAM_BY_ID[p.team];
  const base = { id: p.id, name: p.name, full: p.full, team: p.team, pos: p.pos, ovr: clampOvr(p.ovr), shirt: p.shirt ?? null, nat: p.nat };
  return p.retro
    ? { ...base, rarity: p.rarity, edition: retroEdition(p.rarity), era: p.era, highlight: p.highlight || `Lenda do ${t.name}.`, fact: p.fact || '' }
    : { ...base, rarity: 'comum', edition: 'Champions 2026/27', era: '2026/27', highlight: p.highlight || `Do elenco do ${t.name} na Champions 2026/27.`, fact: p.fact || COMMON_TIPS[p.pos] };
}).map(p => ({ ...p, person: p.id.replace(/-retro$/, ''), attrs: playerAttrs(p.id, p.pos, p.ovr) }));

const UCL_STADIUM_CARDS = UCL_ESTADIOS.filter(s => UCL_TEAM_BY_ID[s.team]).map(s => {
  const t = UCL_TEAM_BY_ID[s.team];
  return s.hist ? histStadium(t, s)
    : { id: s.id, name: s.name, team: s.team, rarity: 'comum', city: s.city || t.city, opened: s.opened, capacity: s.capacity || 30000,
        nickname: s.nickname || s.name, full: s.full || s.name, edition: 'Estádio', fact: s.fact || `Casa do ${t.name}.`, highlight: s.highlight || `Casa do ${t.name}.` };
}).map(s => ({ ...s, mando: STADIUM_BONUS[s.rarity] + (s.capacity >= 60000 ? 1 : 0) }));

// ============================================================
//  Montagem das coleções
// ============================================================
function byRarityThenName(a, b) {
  return RARITIES[b.rarity].order - RARITIES[a.rarity].order || a.name.localeCompare(b.name, 'pt-BR');
}

function build(collectionId, prefix, list, kind) {
  return list
    .slice()
    .sort(byRarityThenName)
    .map((c, i) => ({
      ...c,
      uid: `${prefix}-${c.id}`,
      kind: c.kind || kind,
      collection: collectionId,
      number: i + 1,
      teamData: TEAM_BY_ID[c.team] || UCL_TEAM_BY_ID[c.team] || c,
    }));
}

export const COLLECTIONS = [
  {
    // nome de vitrine sem ano nem "Série A" (marca da competição); o id 'clubes' continua o mesmo
    id: 'clubes', name: 'Escudos do Brasil', short: 'Escudos',
    tagline: 'Os escudos dos 20 clubes da elite e suas edições especiais',
    packTitle: ['BRASIL', 'ESCUDOS'],   // mesma lógica dos pacotes Champions: linha da coleção em cima, categoria em destaque
    theme: { c1: '#0F4C8A', c2: '#FF8A1F', glow: '#2E9BFF' },
    cards: build('clubes', 'clube', CLUB_CARDS, 'team'),
  },
  {
    id: 'jogadores', name: 'Craques do Brasil', short: 'Craques',
    tagline: 'Elenco, ídolos, lendas e versões Prime',
    aviso: 'Edição 2027: novas cartas de jogadores chegam no ano que vem.',
    packTitle: ['BRASIL', 'CRAQUES'],
    theme: { c1: '#3B1670', c2: '#FFC940', glow: '#B866FF' },
    cards: build('jogadores', 'jog', PLAYER_CARDS, 'player'),
  },
  {
    id: 'estadios', name: 'Estádios', short: 'Estádios',
    tagline: 'Os templos do futebol brasileiro',
    packTitle: ['ESTÁDIOS', 'BRASIL'],
    theme: { c1: '#0B5D3B', c2: '#7CFFB2', glow: '#22C67A' },
    cards: build('estadios', 'estadio', STADIUM_CARDS, 'stadium'),
  },
  {
    id: 'mascotes', name: 'Mascotes', short: 'Mascotes',
    tagline: 'Os mascotes oficiais e suas versões raras',
    packTitle: ['MASCOTES', 'OFICIAIS'],
    theme: { c1: '#8A3A0A', c2: '#FFD15C', glow: '#FF8A1F' },
    cards: build('mascotes', 'masc', MASCOT_CARDS, 'mascot'),
  },
  {
    id: 'ucl-clubes', name: 'Champions · Clubes', short: 'UCL Clubes',
    tagline: 'Os 36 clubes da Champions 2026/27 e seus escudos históricos',
    packTitle: ['CHAMPIONS', 'CLUBES'],
    theme: { c1: '#0A1A4F', c2: '#C9D6FF', glow: '#4F7BFF' },
    cards: build('ucl-clubes', 'ucl', UCL_CLUB_CARDS, 'team'),
  },
  {
    id: 'ucl-jogadores', name: 'Champions · Jogadores', short: 'UCL Craques',
    tagline: 'Os craques da Champions 2026/27 e as lendas de cada clube',
    packTitle: ['CHAMPIONS', 'CRAQUES'],
    theme: { c1: '#101A3A', c2: '#7FE3FF', glow: '#2EC5FF' },
    cards: build('ucl-jogadores', 'ujog', UCL_PLAYER_CARDS, 'player'),
  },
  {
    id: 'ucl-estadios', name: 'Champions · Estádios', short: 'UCL Estádios',
    tagline: 'Os palcos da Champions 2026/27 e os estádios que fizeram história',
    packTitle: ['CHAMPIONS', 'ESTÁDIOS'],
    theme: { c1: '#0B2A4A', c2: '#B6F0D2', glow: '#3FD49A' },
    cards: build('ucl-estadios', 'uest', UCL_STADIUM_CARDS, 'stadium'),
  },
  {
    id: 'juizo-final', name: 'DOOMSDAY', short: 'DOOMSDAY',
    tagline: 'Os mascotes viram heróis contra o Urubu von Doom',
    packTitle: ['MASCOTES', 'DOOMSDAY'], packTitleScale: .8,   // letras largas: menor para caber no pacote
    premiumOnly: true,
    paidOnly: true,       // só abre com pacotes comprados (os ganhos de bônus, moedas e partidas abrem as outras coleções)
    theme: { c1: '#2A0B45', c2: '#3DFF8F', glow: '#7B2CFF' },
    cards: build('juizo-final', 'jf', HERO_CARDS, 'mascot'),
  },
];

/** Pacote diário grátis (qualquer coleção): pequena chance de 1 das cartas vir da coleção DOOMSDAY. */
export const FREE_BONUS = { collection: 'juizo-final', chance: 0.02 };

export const UPCOMING = [
  { name: 'Jogadores · Edição 2027', when: 'Ano que vem' },
  { name: 'Camisas Históricas', when: 'Em breve' },
  { name: 'Libertadores', when: '2027' },
  { name: 'Seleções', when: '2027' },
];

export const ALL_CARDS = COLLECTIONS.flatMap(c => c.cards);
export const CARD_BY_UID = Object.fromEntries(ALL_CARDS.map(c => [c.uid, c]));
export const COLLECTION_BY_ID = Object.fromEntries(COLLECTIONS.map(c => [c.id, c]));

// ------------------------------------------------------------
//  Prêmios (brindes) por progresso
// ------------------------------------------------------------
// Regras da versão 4 do estudo: marcos de 25%, 50% e 75% só dão cupom; prêmio físico só em 100%
// (e no Kit Lendário). Prêmio físico exige CPF no resgate online: 1 por CPF em cada coleção.
const P = (collection, prefix, list) => list.map(([at, icon, title, desc]) => ({ id: `${prefix}-${Math.round(at * 100)}`, collection, at, icon, title, desc, physical: at >= 1 }));
export const PRIZES = [
  ...P('clubes', 'cl', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 10% OFF', 'Em camisas de clubes da Série A.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em qualquer produto da loja.'],
    [1.00, 'shirt', 'Camisa de clube', 'Uma camisa de time da Série A à sua escolha (modelo torcedor).'],
  ]),
  ...P('jogadores', 'jg', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 15% OFF', 'Em camisas retrô.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em camisas retrô.'],
    [1.00, 'shirt', 'Camisa retrô de um ídolo', 'Camisa retrô personalizada do seu ídolo.'],
  ]),
  ...P('estadios', 'es', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 10% OFF', 'Em bolas e acessórios.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em qualquer produto da loja.'],
    [1.00, 'mug', 'Caneca Estádios', 'Caneca exclusiva e personalizada da coleção Estádios.'],
  ]),
  ...P('mascotes', 'ma', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 10% OFF', 'Em produtos infantis.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em qualquer produto da loja.'],
    [1.00, 'shirt', 'Conjunto infantil Versatte', 'Camisa e short infantis do clube à sua escolha.'],
  ]),
  ...P('juizo-final', 'jf', [
    [0.25, 'ticket', 'Cupom 10% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 15% OFF', 'Em qualquer produto da loja.'],
    [0.75, 'ticket', 'Cupom 20% OFF', 'Em qualquer produto da loja.'],
    [1.00, 'star', 'Camiseta de herói ou quadro', 'À sua escolha: uma camiseta temática de super-herói ou um quadro/pôster decorativo de heróis.'],
  ]),
  ...P('ucl-clubes', 'uc', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 10% OFF', 'Em camisas de clubes europeus.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em qualquer produto da loja.'],
    [1.00, 'shirt', 'Camisa de clube europeu', 'Uma camisa de um clube da Champions à sua escolha.'],
  ]),
  ...P('ucl-jogadores', 'uj', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 15% OFF', 'Em camisas de clubes europeus.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em camisas de clubes europeus.'],
    [1.00, 'shirt', 'Camisa de um craque europeu', 'Camisa personalizada de um craque da Champions.'],
  ]),
  ...P('ucl-estadios', 'ue', [
    [0.25, 'ticket', 'Cupom 5% OFF', 'Em qualquer produto da loja.'],
    [0.50, 'ticket', 'Cupom 10% OFF', 'Em acessórios.'],
    [0.75, 'ticket', 'Cupom 15% OFF', 'Em qualquer produto da loja.'],
    [1.00, 'mug', 'Caneca Palcos da Europa', 'Caneca exclusiva da coleção.'],
  ]),
  { id: 'master', collection: null, at: 1.00, icon: 'trophy', title: 'Kit Lendário Versatte', desc: 'Camisa modelo jogador + caneca exclusiva + cupom 25% OFF. Para quem completar todas as coleções.', physical: true },
];

// ------------------------------------------------------------
//  Campeonatos do Modo Clube (cada um com o seu troféu 3D)
//  level: dificuldade extra dos rivais · rewards: moedas por campanha
// ------------------------------------------------------------
export const COMPETITIONS = {
  liga: {
    id: 'liga', name: 'Liga Versatte', trophy: 'Taça dos Pontos Corridos',
    format: 'Pontos corridos', size: 8, level: 0,
    desc: '8 clubes em turno único. Quem somar mais pontos é campeão.',
    games: '7 jogos', color: '#FFC940',
    rewards: { champion: 200, pack: 'premium', 2: 80, 3: 40, other: 15 },
  },
  copa: {
    id: 'copa', name: 'Copa Versatte', trophy: 'Troféu Mata-Mata',
    format: 'Mata-mata', size: 16, level: 1,
    desc: '16 clubes em jogo único. Perdeu, está fora — empate vai para os pênaltis.',
    games: 'até 4 jogos', color: '#C7D2E0',
    rewards: { champion: 300, pack: 'premium', final: 120, semi: 60, quartas: 30, oitavas: 10 },
  },
  continental: {
    id: 'continental', name: 'Supercopa das Estrelas', trophy: 'Taça Continental',
    format: 'Grupos + mata-mata', size: 16, level: 2,
    desc: '4 grupos de 4. Os dois melhores de cada grupo avançam para o mata-mata.',
    games: 'até 6 jogos', color: '#3DFF8F',
    rewards: { champion: 400, pack: 'lendario', final: 150, semi: 80, quartas: 40, grupos: 15 },
  },
};
export const KO_ROUND_NAMES = { 16: 'Oitavas de final', 8: 'Quartas de final', 4: 'Semifinal', 2: 'Final' };
