# Versatte Cards — protótipo

Jogo de cartas colecionáveis para a **Versatte Sports**: o cliente abre um pacote grátis por dia, compra pacotes extras, completa álbuns temáticos e troca o progresso por brindes (cupons nos marcos do álbum e um prêmio físico, como camisa ou caneca, ao completá-lo). As cartas também montam um time no **Modo Clube**, uma liga com partidas simuladas.

Protótipo de demonstração desenvolvido por **Beyond Bits**, para validar a ideia com a equipe da Versatte.

> **Jogo para maiores de 18 anos.** Os pacotes têm cartas sorteadas e podem ser comprados com dinheiro (ECA Digital, Lei 15.211/2025, art. 20). O app mostra um aviso na primeira abertura e o cadastro exige a data de nascimento: o servidor recusa menores e guarda só o registro de que a pessoa é maior de idade, não a data.

## Conta online e multiplayer

O jogo funciona de dois jeitos:

- **Com conta (online):** cadastro e login de verdade. Cartas, moedas e pacotes ficam **no servidor**: sorteio, trocas e recompensas são validados lá, o que impede trapaça. Dá para jogar em qualquer aparelho.
- **Offline (demonstração):** tudo no aparelho, como nas versões anteriores. É a opção oferecida enquanto o servidor não estiver no ar.

O servidor é um Cloudflare Worker que usa o **mesmo banco Postgres do beyond-assist (Lisa)**, com tabelas próprias `versatte_*`. O código, a implantação e as decisões estão em [server/README.md](server/README.md).

**Multiplayer** (ícone de pessoa no topo, ou "Online"):

- **Lista de jogadores:** busca por nome, com quem está online, o nome do clube e quantas cartas a pessoa tem. Toque em **Desafiar** e escolha o modo:
  - **🔄 Trocar cartas:** os dois montam a mesa e confirmam. Qualquer mudança desfaz as confirmações. **Só cartas repetidas entram na mesa:** cada conta fica sempre com pelo menos 1 cópia (o servidor confere ao montar a oferta e o banco, de novo, ao concluir). Isso impede que amigos passem a mesma carta de conta em conta para resgatar vários prêmios. A troca é atômica no banco: se alguém não tiver mais a carta, nada se move. Quando conclui, roda a **animação especial**: as cartas viram energia, giram uma em volta da outra, explodem em luz e aparecem do outro lado.
  - **⚽ Amistoso online:** seu clube contra o clube do outro. A partida é simulada no servidor e os dois assistem ao mesmo jogo, no jogo de botão ou no Modo Simulação. Os jogadores emprestados são sorteados no servidor. Rende moedas.
  - **🏆 Torneio online:** mata-mata (4 ou 8 vagas, com pênaltis) ou pontos corridos, com até 8 amigos e as vagas restantes preenchidas por robôs. Cada rodada é jogada quando todos tocam em "Estou pronto"; o organizador pode forçar. O campeão leva 250 moedas, um pacote premium e o **troféu online 3D**, um cálice de cristal neon.
- **Convites e notificações:** convites recebidos e enviados, trocas abertas e partidas novas, com notificação na tela e contador no topo.

## Coleções

| Coleção | Cartas | Comum | Rara | Muito rara | Especial |
|---|---|---|---|---|---|
| **Escudos do Brasil** (id `clubes`) | 32 | os 20 escudos oficiais | 6 × Uniforme 2 | 4 × Histórica (retrô) | 2 × Campeão (dourada) |
| **Craques do Brasil** (id `jogadores`) | 56 | 20 atletas do elenco 2026, um por clube, todas as posições | 18 ídolos | 13 lendas | 5 versões Prime |
| **Estádios** | 19 | 6 | 9 | 3 | Maracanã |
| **Mascotes** | 29 | os 20 mascotes oficiais | 4 × Neon | 3 × Lendário | 2 × Supremo |
| **DOOMSDAY** | 20 | 7 | 6 | 4 | 3 (Urubu von Doom, Senhor Raposástico, Galoverine) |

- **Jogadores comuns (teste):** 19 dos 20 são atletas reais do elenco 2026, e só Marlon Siqueira (Remo) é fictício. Antes do lançamento é preciso licenciar o nome e a imagem dos atletas em atividade, ou trocá-los de volta por fictícios em [js/data.js](js/data.js) (`COMMON_PLAYERS`).
- **DOOMSDAY** (antiga Juízo Final) só sai em pacotes premium ou lendários (a coleção inteira, não só as especiais). Cada mascote da Série A vira um personagem da Marvel, com nome de trocadilho (mascote + personagem): o Urubu (Flamengo) é o **Urubu von Doom** (Doutor Destino), a maior ameaça; o Raposão (Cruzeiro) é o **Senhor Raposástico** (Senhor Fantástico) e o Galo (Atlético-MG) é o **Galoverine** (Wolverine), as três especiais. Magnetovô (Coritiba) e Dentes-de-Caipira (Mirassol) também são vilões. O nome real do personagem aparece no detalhe da carta. Cada carta usa a foto do mascote do próprio clube.
  - **⚠ Marcas de terceiros:** os nomes dos personagens são marcas da Marvel/Disney. **Não publique esta coleção com venda de pacotes sem licença**; antes do lançamento, leve o caso ao Jurídico/Compliance ou troque por nomes originais em [js/data.js](js/data.js) (`HERO_CARDS`).
  - O id interno continua `juizo-final` (prefixo `jf`): progresso, prêmios e cartas já guardados continuam valendo. As cartas da versão antiga passam sozinhas para o personagem do mesmo clube (`LEGACY_UIDS`, aplicado no aparelho e no servidor). Publique o app e o servidor juntos.

## Imagens das cartas

Arquivo editável: [js/imagens.js](js/imagens.js). Ele traz uma linha por carta (148 no total):

```js
'clube-fla': 'assets/cartas/clubes/clube-fla.png',   // com imagem
'clube-pal': '',                                      // vazio = arte automática
'jog-pele-prime': { src: 'assets/cartas/jogadores/pele.png', modo: 'jogador', escala: 1.05, y: '-2%' },
```

- Se o campo estiver vazio, ou se o arquivo não existir ou falhar ao carregar, a carta usa a arte gerada automaticamente. Nada quebra.
- Os efeitos de raridade (moldura, holográfico, brilho, raios) continuam por cima da imagem.
- Tamanhos recomendados:
  - **Escudo:** PNG transparente, 512×512.
  - **Jogador:** PNG transparente, 600×800, com o busto apoiado na base.
  - **Estádio:** 630×880, preenche a carta.
  - **Mascote:** PNG transparente, 600×600.
- A página **`imagens.html`** (ex.: `https://…/Versatte_card_game/imagens.html`) lista todas as cartas, mostra quais já têm imagem e procura PNGs salvos nos caminhos sugeridos (`assets/cartas/<coleção>/<id>.png`). Ela também gera o trecho pronto para colar no `imagens.js`.
- **Miniaturas (desempenho):** as cartas pequenas (álbum, grades, troca, identidade do clube) usam uma versão leve da imagem em `assets/cartas-mini/` (WebP com até 360 px de largura). As cartas grandes (detalhe, vitrine, abertura de pacote) continuam com a original. Depois de adicionar ou trocar imagens, rode `python tools/gerar-miniaturas.py` (precisa de Python 3 com Pillow) e faça commit da pasta `assets/cartas-mini/`. Se a miniatura de alguma imagem faltar, a carta usa a original sozinha: nada quebra, só fica mais pesado.
- **Teste de imagens reais:** escudos, estádios, jogadores (fotos em ação) e mascotes já têm imagens. Os personagens da DOOMSDAY usam a imagem do mascote do próprio clube. Parte vem do Wikimedia Commons (licença livre) e parte de sites de clubes e de notícias **sem licença livre**, incluída só para teste. Fonte, autor e licença de cada imagem estão em [assets/cartas/CREDITOS.md](assets/cartas/CREDITOS.md). Antes do lançamento, troque as não livres e faça o licenciamento de marcas, mascotes e direito de imagem.

## Modo Clube (aba "Jogar")

1. **Criar o clube:** dê um nome e escolha um **escudo** (carta de Clubes), um **estádio** e um **mascote**.
2. **Escalar o elenco:** **5 titulares** (goleiro + 4) e **5 reservas**, em três formações:
   - 2-1-1: defensiva;
   - 1-2-1: equilibrada;
   - 1-1-2: ofensiva.
3. **Disputar campeonatos**, cada um com o seu **troféu em 3D**. Os rivais ficam mais fortes a cada edição, e também há amistosos rápidos.

### Campeonatos

| Campeonato | Formato | Troféu 3D | Prêmio do campeão |
|---|---|---|---|
| **Liga Versatte** | Pontos corridos: 8 clubes, turno único (7 jogos) | Taça dos Pontos Corridos (ouro, alças, estrela) | 200 moedas + pacote premium |
| **Copa Versatte** | Mata-mata: 16 clubes, jogo único (até 4 jogos) | Troféu Mata-Mata (prata, bola facetada, louros de ouro) | 300 moedas + pacote premium |
| **Supercopa das Estrelas** | 4 grupos de 4, os 2 melhores avançam para quartas, semi e final (até 6 jogos) | Taça Continental (ouro, faixas verdes, globo e estrelas) | 400 moedas + pacote lendário |

- **Mata-mata empatado:** vai para a **disputa de pênaltis**, com 5 cobranças e morte súbita. A chance de gol depende da finalização do cobrador contra o goleiro. As cobranças são mostradas uma a uma, com o goleiro voando para um dos cantos.
- **Na tela Jogar:**
  - classificação da Liga, grupos com os classificados destacados e chaveamento do mata-mata;
  - **Sala de troféus**, com os troféus 3D conquistados (os não conquistados aparecem escuros);
  - para o campeão, celebração com o troféu entrando girando, raios, confete e moedas.
- **Recompensas da campanha:** mesmo eliminado, você ganha moedas pela fase alcançada.
- **Na simulação:** um time forte é campeão da Liga em cerca de 53% das vezes, da Copa em 12% e da Supercopa em 8%.
- **Implementação:** os troféus são desenhados em tempo real com WebGL (three.js, carregado do jsDelivr), sem arquivos de imagem. Dá para girar com o dedo. Se o aparelho não tiver WebGL, aparece um ícone 🏆.
- **Arquivos:** o código fica em [js/game/tournament.js](js/game/tournament.js), [js/game/trophy3d.js](js/game/trophy3d.js) e [js/game/shootout.js](js/game/shootout.js).

### Empréstimo do baralho

Quem ainda não tem a carta pode usar o **baralho**, sempre com desempenho reduzido. As regras ficam em `LOAN`, em [js/data.js](js/data.js).

- **Jogadores (sorteados):** você não escolhe o emprestado. Reserva até **3 vagas de empréstimo** no elenco e, **a cada partida**, um jogador do baralho é **sorteado** para cada vaga.
  - Para titulares, o sorteado é da posição da vaga.
  - Chances: 62% comum, 26% rara, 9% muito rara e 3% especial.
  - O sorteado rende **80%**.
  - Antes do jogo, os sorteados são revelados carta a carta. O sorteio fica guardado para aquela partida: sair e voltar não sorteia de novo.
- **Escudo, estádio e mascote:** são escolhidos no baralho, com efeito reduzido.
  - Escudo: moral −2 e sem química.
  - Estádio e mascote: rendem metade.

"Escalar melhores" usa primeiro as suas cartas e cria vagas de empréstimo só onde faltar. Na simulação, um clube sem nenhuma carta vence cerca de 11% dos jogos; com as cartas comuns próprias, cerca de 43%.

### Como as cartas influem no jogo

| Carta | Efeito |
|---|---|
| Jogador | 4 atributos: **ATA** (finalização), **MEI** (criação), **DEF** (marcação) e **GOL** (goleiro). Fora de posição, rende menos. |
| Escudo | **Moral** +0 a +3 em todos os setores, conforme a raridade. Cada titular do mesmo clube do escudo dá **química** +1. |
| Estádio | **Mando** +2 a +7 nos jogos em casa (estádios grandes dão +1). |
| Mascote | Uma **habilidade**: Ataque, Muralha, Meio, Reflexo, Torcida, Pressão (fim de jogo), Raça (quando perdendo), Contra-ataque, Sorte (gol rival na trave) ou Caos (enfraquece o rival). |

### Como a partida é simulada

O motor ([js/game/engine.js](js/game/engine.js)) decide o jogo:

- **Posse de bola:** decidida pela **criação** de cada time.
- **Chances de gol:** dependem de **ataque × defesa**.
- **Finalização:** acerto, defesa, trave ou fora dependem de **ataque × (defesa + goleiro)**.
- **Outros lances:** faltas, cartões, expulsões, cansaço depois dos 60' e substituições aos 65'.

O jogador escolhe no pré-jogo como assistir (a escolha fica salva):

- **⚽ Jogo de botão:** [js/game/match.js](js/game/match.js), descrito abaixo.
- **📊 Modo Simulação:** [js/game/textmatch.js](js/game/textmatch.js). Narração minuto a minuto com:
  - placar com as cores dos times e cronômetro;
  - linha do tempo dos 90 minutos com gols e expulsões;
  - artilheiros com os minutos dos gols;
  - barra de pressão e estatísticas ao vivo (posse, finalizações, no alvo, faltas e cartões);
  - jogadas de preparação antes de cada chance e comentários de ambiente;
  - efeitos de gol, trave e expulsão;
  - controles de velocidade e pausa, e um botão de resultado final.

A tela do jogo de botão **encena** o resultado com física.

**Cada jogador é um agente independente:**

- **Posicionamento:** o bloco do time sobe, desce e corre de lado acompanhando a bola.
- **Sem a bola:** cada um ainda se desloca por conta própria. Atacantes e meias **infiltram** no espaço; defensores **marcam** o atacante mais próximo entre ele e o gol.
- **Pressão e cobertura:** o defensor mais perto **pressiona** o portador e o segundo **faz a cobertura**.
- **Goleiro:** acompanha a bola na frente do gol e **voa** nas defesas.
- **Portador:** conduz com toquinhos, **dribla** fugindo do marcador e escolhe o **passe** pelo companheiro mais livre e mais à frente.

**A bola tem física:**

- **No chão e no ar:** atrito no gramado, altura (passes longos e chutes por cima) e quique.
- **Passe:** mira onde o companheiro **vai estar**.
- **Mureta:** a bola bate na lateral, como no futebol de botão.

**Lances do motor construídos em campo:**

- **Troca de posse:** acontece por **desarme** ou **passe interceptado**.
- **Finalização:** o finalizador se apresenta, recebe, conduz até a zona de chute e bate.
- **Desfechos:** gol na rede, defesa espalmada, trave com rebote ou bola para fora com tiro de meta.
- **Bola parada:** pênalti com o posicionamento de todos fora da área, falta com o jogador derrubado e cartão, expulso saindo pela lateral.
- **Gol:** o artilheiro corre para a bandeirinha, com o time atrás, e há nova saída de bola do meio.

Efeitos: "GOOOL" com a carta do artilheiro, explosão de partículas, tremor, rede balançando, torcida, vibração e telas de vitória e título. A partida tem velocidade 1x/2x/4x e um botão para pular até o fim.

## Prêmios

Regras da versão 4 do estudo de viabilidade (`PRIZES`, em [js/data.js](js/data.js)):

- **Marcos de 25%, 50% e 75%:** só cupons de desconto (5% a 20%), em todas as coleções.
- **100% da coleção:** um prêmio físico. Clubes: camisa de clube (modelo torcedor). Jogadores: camisa retrô personalizada. Estádios: caneca exclusiva. Mascotes: conjunto infantil Versatte. DOOMSDAY: camiseta temática de super-herói **ou** quadro/pôster de heróis, à escolha. Champions: camisa de clube europeu, camisa de craque europeu e caneca.
- **Desafio Lendário (todas as coleções):** Kit Lendário com camisa modelo jogador, caneca exclusiva e cupom de 25%.
- **CPF no prêmio físico (contas online):** para resgatar, a conta informa o CPF, e cada CPF resgata 1 prêmio físico por coleção (e 1 Kit Lendário). O número do CPF não é guardado: o servidor grava só um HMAC dele (tabela `versatte_premios_cpf`, migração `004`), o que basta para recusar o mesmo CPF em outra conta. Cupons não pedem CPF. No modo offline (demonstração) os códigos continuam fictícios e não há CPF.
- A tabela de chances fica na **Loja**, ao lado das ofertas, antes de cada compra.
- **Validação jurídica pendente:** promoção comercial (Lei 5.768/71), ECA Digital (18+), LGPD (CPF) e licenciamento de marcas e atletas.

## Economia: moedas Versatte

As moedas são ganhas jogando e trocadas por pacotes na **Loja**. As regras ficam em `COINS` e `SHOP.coinOffers`, em [js/data.js](js/data.js).

**Limite diário (contas online):** moedas de partidas contra o computador, amistosos online e torneios online somam no máximo **1.500 por dia** (`LIMITES.diaMoedas`, no servidor). O que passa do limite não entra, e a tela de resultado da partida online mostra uma linha "Limite diário de moedas" com o desconto.

| Como ganhar | Moedas |
|---|---|
| Vitória / empate / derrota | +30 / +12 / +5 |
| Cada gol marcado | +4 |
| Não sofrer gol | +6 |
| A cada 3 vitórias seguidas | +40 |
| A cada 5 vitórias seguidas | +1 pacote básico |
| Título da Liga | +200 e +1 pacote premium |
| 2º / 3º / demais | +80 / +40 / +15 |
| Carta repetida | +5 / +15 / +40 / +100 (pela raridade) |
| Amistoso | metade |
| Cadastro | +100 |

| Trocar por | Preço | Conteúdo |
|---|---|---|
| Pacote básico | 120 | 3 cartas, menos repetidas que o diário |
| Pacote premium | 300 | 4 cartas, a 4ª é Rara ou melhor |
| Pacote lendário | 900 | 4 cartas, a 4ª é Muito rara (80%) ou Especial (20%) |

Na média, uma partida rende cerca de 25 moedas. Um pacote básico sai a cada 4 ou 5 jogos e um premium a cada 12, aproximadamente. No fim de cada partida, as moedas "voam" até o contador do topo. Os pacotes ficam guardados em **Meus pacotes**, na tela inicial, e você escolhe em qual coleção abrir.

## Modo beta tester

O painel do administrador tem, na **Visão geral**, o **Modo da aplicação**: *Normal* ou *Beta tester*, trocado com um clique (e um segundo toque para confirmar). O modo fica no banco (`versatte_config`, migração `006_beta.sql`) e vale para todo mundo em até 30 segundos: toda resposta da API leva o cabeçalho `x-versatte-modo`, e o app redesenha quando ele muda. As regras ficam em `js/modo.js`, compartilhado pelo app e pelo servidor.

| No beta tester | Detalhe |
|---|---|
| Sem DOOMSDAY e Mascotes | As coleções somem das telas e o servidor recusa abrir, trocar ou usar essas cartas; o Modo Clube fica sem a vaga de mascote (os times do computador também). O bônus de 2% da DOOMSDAY no pacote diário fica desligado. |
| Sem compras com dinheiro | A Loja só troca moedas; o servidor recusa pedidos na InfinitePay e compras simuladas. |
| Sem prêmios | A aba Prêmios some (no celular, "Cartas" ocupa a vaga) e o servidor recusa resgates. Os textos de cadastro e dos termos não falam de brindes. |
| Moedas em dobro | Partidas, amistosos, campeonatos e torneios online rendem ×2 (o app manda o valor normal e o servidor dobra); o teto diário vai a 3.000 e as boas-vindas a 200. |
| Pacotes pela metade | Básico 60, premium 150, lendário 450 moedas. |

**Beta tester na conta:** quem cria a conta com o beta ligado já nasce beta tester; o administrador marca ou desmarca qualquer conta na ficha (filtro "Beta testers" na lista). A marca fica para benefícios futuros e aparece no perfil do jogador.

**Volta ao normal:** tudo volta como era (coleções, compras, prêmios, preços e moedas). Cada vez que o beta liga, abre-se um período (`periodos`); as cartas cuja 1ª e última cópia caíram dentro de um período beta **não contam para os prêmios** (conseguindo de novo fora do beta, passam a contar). A tela de Prêmios avisa quantas cartas do beta ficaram de fora.

## Compras com dinheiro (InfinitePay)

Os pacotes premium da Loja (1 por R$ 4,90 · 5 + 1 por R$ 19,90 · 12 + 3 por R$ 39,90, em `SHOP.offers`) são pagos pelo **Checkout Integrado da InfinitePay**, com Pix ou cartão de crédito:

1. Na Loja, o jogador escolhe a oferta e toca em **Pagar**. O servidor cria o pedido e o link de pagamento, e o app leva o jogador até a página da InfinitePay. Os dados do cartão ficam só com a InfinitePay.
2. Depois de pagar, a InfinitePay devolve o jogador ao jogo. O app pede ao servidor para conferir, e a InfinitePay também avisa o servidor.
3. O servidor só credita os pacotes depois de conferir o pagamento na própria InfinitePay. A tela mostra **Compra aprovada!**, com o comprovante, e a compra aparece em **Suas compras**, na Loja.

Regras:

- Só contas online e maiores de 18.
- Limite de **R$ 200 por dia** por conta (`SHOP.limitPerDay`). Links abertos na última hora também contam.
- Probabilidades sempre visíveis na Loja.
- Estorno: feito na InfinitePay. Depois, um administrador marca o pedido no servidor e os pacotes não abertos daquela compra saem da conta.

Configuração e rotas: [server/README.md](server/README.md#compras-com-dinheiro-infinitepay-e-18). Sem a InfiniteTag configurada no servidor, e no modo offline, a compra continua **simulada**, sem cobrança. O código do app fica em [js/pagamento.js](js/pagamento.js) e [css/pagamento.css](css/pagamento.css).

## Mecânica de sorteio

As regras ficam em [js/data.js](js/data.js) (`PACKS`, `PRIZES`, `SHOP`) e podem ser ajustadas sem mexer no motor:

- **Diário:** 70% comum · 24% rara · 5% muito rara · 1% especial por carta. Tem **55% de tendência a repetir** cartas que o jogador já tem.
- **Premium:** 60/28/10/2% nas 3 primeiras cartas; a 4ª é Rara ou melhor (75/21/4%). Tem **15% de tendência a trazer cartas que faltam**.
- **Garantia:** se 14 pacotes premium seguidos vierem sem Especial, o 15º traz uma com certeza (nunca passa de 14 seguidos sem Especial).

## Modo debug

Fica no ícone roxo no topo da tela. Ele oferece:

- **Roteiro de apresentação em 7 passos:** o último é "Montar um clube e jogar a Liga".
- **Coleções e pacotes:** relógio simulado, forçar raridade e preencher coleção.
- **Modo Clube:**
  - dar o kit inicial: escudo, 2 estádios, 2 mascotes e 12 jogadores de todas as posições;
  - dar todas as cartas e +1 pacote lendário ou +500 moedas;
  - criar um clube automático;
  - ir para a decisão do campeonato (última rodada ou final);
  - forçar pênaltis no próximo mata-mata;
  - ganhar os 3 troféus (para ver a sala de troféus);
  - apagar o clube.
- **Simulação Monte Carlo** do balanceamento.

## Rodar localmente

Os módulos ES não carregam via `file://`; é preciso um servidor estático:

```bash
python -m http.server 8000
# abra http://localhost:8000
```

## Publicar no GitHub Pages

Basta fazer push na branch `main`: o Pages publica a raiz do repositório. Todos os caminhos são relativos e há um `.nojekyll`, então nenhum build é necessário.

## Estrutura

```
index.html              casca do app, intro e barra de navegação
imagens.html            catálogo e conferência das imagens das cartas
css/styles.css          visual base (cartas, pacote 3D, telas)
css/game.css            novos tipos de carta e Modo Clube
js/data.js              coleções, cartas, atributos, raridades, odds, prêmios
js/imagens.js           relação carta → imagem (editável)
js/state.js             progresso do jogador (localStorage)
js/gacha.js             sorteio, garantia e Monte Carlo
js/pack.js              pacote 3D e sequência de abertura
js/cards.js             renderização das cartas (imagem ou arte SVG) e montagem sob demanda das listas
tools/gerar-miniaturas.py  miniaturas WebP das imagens das cartas (assets/cartas-mini/)
js/views.js             início, álbum, cartas, prêmios, loja, detalhe
js/game/engine.js       Modo Clube: força dos times, simulação e liga
js/game/match.js        Modo Clube: partida animada (futebol de botão)
js/game/textmatch.js    Modo Clube: Modo Simulação (partida narrada)
js/game/tournament.js   Modo Clube: campeonatos (pontos corridos, mata-mata, grupos)
js/game/trophy3d.js     Modo Clube: troféus 3D (WebGL)
js/game/shootout.js     Modo Clube: disputa de pênaltis
js/game/online-core.js  regras online compartilhadas com o servidor (times, partidas, torneios)
js/game/multiplayer.js  telas do multiplayer (jogadores, convites, trocas, torneios)
js/economy-core.js      regras da economia compartilhadas com o servidor
js/net/online.js        conta, sessão, API e caixa de entrada (polling)
js/net/economy.js       economia: local (offline) ou pelo servidor (online)
js/config.js            endereço da API
js/pagamento.js         aviso de 18+, checkout da InfinitePay, volta do pagamento e "Suas compras"
css/pagamento.css       estilos dessas telas
server/                 Versatte API (Cloudflare Worker + SQL do banco)
js/game/club.js         Modo Clube: telas de clube, escalação e liga
js/debug.js             painel de debug
js/fx.js                partículas, sons sintetizados, vibração e tilt 3D
assets/cartas/          imagens das cartas (uma pasta por coleção)
```

## Observações para a versão final

- **Imagens e nomes:** escudos, nomes e imagens de clubes e atletas exigem licenciamento antes do lançamento.
- **Conteúdo:** as curiosidades são demonstrativas e devem ser revisadas pela Versatte.
- **Dados pessoais:** a conta online guarda nome e e-mail no banco do beyond-assist. Antes de abrir ao público, é preciso revisar os termos e a política de privacidade (o texto atual é um rascunho), ter backup do banco e passar pela avaliação de Governança e Compliance (LGPD).
- **Pagamentos:** a integração com a InfinitePay está pronta e testada com um simulador. Para ligar, configure a InfiniteTag no servidor, aplique `server/db/003_pagamentos.sql` e faça o deploy (passo a passo em [server/README.md](server/README.md)).
- **18+:** a verificação é por data de nascimento declarada. Confirme com o jurídico se isso basta para o art. 20 do ECA Digital e o seu decreto, ou se é preciso uma verificação mais forte.
- **Probabilidades:** manter a tabela de odds visível na loja é uma boa prática de transparência para mecânicas de pacotes pagos.
