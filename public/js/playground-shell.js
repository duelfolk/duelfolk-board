/* DuelFolk Board Playground — shell interactions (selection bar, directory filter/search, 6-locale labels) */
(function () {
  'use strict';

  if (document.body && document.body.classList.contains('pg-match-page')) return;

  var DICT = {
    en: {
      home_h1_a: 'Classic boards.',
      home_h1_b: 'Instant duels.',
      home_sub: 'Eight timeless strategy games in one bright playground. Challenge a friend with a room code or sharpen your game against AI — free, instant, right in your browser.',
      hero_badge: '8 classic boards · Free 1v1 rooms',
      play_chess: 'Play Chess',
      browse_all: 'Browse all 8 boards',
      trust_1: 'Free forever',
      trust_2: 'No download or sign-up',
      trust_3: 'Phone, tablet & desktop',
      friend_h2: 'Duel a friend. Right now.',
      friend_sub: 'Pick a board, share the room link or 6-character code — you are both in.',
      rail_chip: '1v1 rooms open',
      open_lobby: 'Open lobby →',
      step1_t: 'Pick your game',
      step1_b: 'From deep Chess and Go to two-minute Gomoku and Connect 4.',
      step2_t: 'Share the code',
      step2_b: 'Create a Friend Room and send the link or 6-character code in chat.',
      step3_t: 'Play & rematch',
      step3_b: 'Built-in clocks and one-tap rematches keep the duel going.',
      dir_title: 'Find your next board',
      dir_sub: 'Every square cover opens that game\'s mode lobby — AI, friend rooms and pass & play.',
      filter_all: 'All games',
      filter_fast: 'Quick rounds',
      filter_strategy: 'Deep strategy',
      filter_1v1: '1v1 Duel',
      search_ph: 'Search games... (e.g. chess, 围棋)',
      empty_t: 'No boards matched your search',
      empty_p: 'Try another keyword or reset the filters to see all 8 games.',
      reset_filters: 'Reset filters',
      other_cat_t: 'In the mood for something else?',
      games_unit: 'games',
      lobby_eyebrow: 'BoardDuel Arena · Free to play',
      quick_play: 'Play vs AI',
      all_modes: 'All modes below',
      lobby_float_a: 'Friend rooms open',
      free_noreg: 'Free · No signup',
      choose_duel: 'Choose your duel',
      choose_duel_sub: 'Tap a card to play that duel right away.',
      start_cta: 'Start game',
      lb_title: 'Weekly leaderboard',
      chip_ai: '3 levels · Instant',
      chip_friend: 'Invite link · Code',
      chip_pass: 'Same screen · 2P',
      chip_master: 'Hard AI · Tough',
      chip_tournament: 'Bracket · Hub',
      chip_ranked: 'Rated · Elo',
      search_aria: 'Search boards',
      random_aria: 'Open a random board',
      yellow_h2: 'Daily boards & your ladder',
      yellow_sub: 'Three rotating boards a day, real player standings and coins to spend in the shop.',
      soon_note: 'Still in development — not open yet',
      lb_no_feed: 'Live leaderboard feed runs on the official site — preview has no ranking feed.'
    },
    zh: {
      home_h1_a: '经典棋局，',
      home_h1_b: '指尖对决。',
      home_sub: '八款历久弥新的策略棋类，一座明亮快乐的游乐场。用房码约战好友，或与 AI 切磋棋艺——免费、秒开、就在浏览器里。',
      hero_badge: '8 款经典棋类 · 免费 1v1 房',
      play_chess: '下国际象棋',
      browse_all: '浏览全部 8 款棋',
      trust_1: '永久免费',
      trust_2: '免下载 · 免注册',
      trust_3: '手机平板电脑全支持',
      friend_h2: '现在就和好友来一局',
      friend_sub: '选一款棋，分享房间链接或 6 位房码，好友立刻入座。',
      rail_chip: '1v1 房间开放中',
      open_lobby: '进入大厅 →',
      step1_t: '挑一款喜欢的棋',
      step1_b: '从深邃的国际象棋、围棋，到几分钟一局的五子棋、四子棋。',
      step2_t: '把房码发给好友',
      step2_b: '创建好友房间，把链接或 6 位字母房码发到聊天窗口。',
      step3_t: '开战，再来一局',
      step3_b: '内置棋钟与一键再战，让精彩对局停不下来。',
      dir_title: '发现你的下一款棋',
      dir_sub: '每张封面都通往对应棋类的模式大厅——人机、好友房与同屏双人任你选。',
      filter_all: '全部',
      filter_fast: '轻快对局',
      filter_strategy: '深度策略',
      filter_1v1: '1v1 对战',
      search_ph: '搜索棋类…（如：象棋、围棋）',
      empty_t: '没有找到匹配的棋类',
      empty_p: '换个关键词试试，或重置筛选查看全部 8 款棋。',
      reset_filters: '重置筛选',
      other_cat_t: '想换个口味？看看其他竞技场',
      games_unit: '款棋',
      lobby_eyebrow: 'BoardDuel 竞技场 · 免费开玩',
      quick_play: '与 AI 对战',
      all_modes: '查看全部模式',
      lobby_float_a: '好友房随时开',
      free_noreg: '免费 · 免注册',
      choose_duel: '选择你的对战方式',
      choose_duel_sub: '点击卡片立即开始该玩法对决。',
      start_cta: '立即开局',
      lb_title: '本周高手榜',
      chip_ai: '3 档难度 · 秒开',
      chip_friend: '链接邀请 · 房码',
      chip_pass: '同屏双人 · 轮流落子',
      chip_master: '大师难度 AI',
      chip_tournament: '锦标赛赛场',
      chip_ranked: '天梯积分 · Elo',
      search_aria: '搜索棋类',
      random_aria: '随机打开一款棋',
      yellow_h2: '今日棋盘与你的天梯',
      yellow_sub: '每天轮换三款棋打卡，查看真实高手榜，把对局赢来的金币拿去兑换好礼。',
      soon_note: '功能仍在开发打磨中，暂未开放',
      lb_no_feed: '实时排行榜接口在正式站开放，预览域暂无排名数据。'
    },
    ja: {
      home_h1_a: '定番ボードゲーム、',
      home_h1_b: '今すぐ対決。',
      home_sub: '8つの名作戦略ゲームがそろう明るいプレイグラウンド。ルームコードで友達と対戦したり、AIと腕試ししたり——無料・即プレイでブラウザですぐ遊べます。',
      hero_badge: '8つの定番ボード · 無料1v1ルーム',
      play_chess: 'チェスを遊ぶ',
      browse_all: '8つのゲーム一覧',
      trust_1: '完全無料',
      trust_2: 'ダウンロード・登録不要',
      trust_3: 'スマホ・タブレット・PC対応',
      friend_h2: '友達と今すぐ対戦しよう',
      friend_sub: 'ボードを選んで、ルームリンクか6文字コードを共有するだけ。',
      rail_chip: '1v1ルーム募集中',
      open_lobby: 'ロビーを開く →',
      step1_t: 'ゲームを選ぶ',
      step1_b: 'チェスや囲碁から、短時間の五子棋・コネクトフォーまで。',
      step2_t: 'コードを共有',
      step2_b: 'フレンドルームを作り、リンクか6文字コードを送りましょう。',
      step3_t: '対局＆リマッチ',
      step3_b: '時計とワンタップ再戦ですぐ次の勝負へ。',
      dir_title: '次に遊ぶボードを探す',
      dir_sub: 'カバーをタップするとモードロビーへ。AI・友達ルーム・画面共有対戦が選べます。',
      filter_all: 'すべて',
      filter_fast: '手軽な対局',
      filter_strategy: '本格戦略',
      filter_1v1: '1v1対戦',
      search_ph: 'ゲームを検索…（例：チェス、囲碁）',
      empty_t: '一致するゲームが見つかりません',
      empty_p: '別のキーワードを試すか、絞り込みをリセットしてください。',
      reset_filters: 'リセット',
      other_cat_t: '他のジャンルも遊びたい方へ',
      games_unit: 'ゲーム',
      lobby_eyebrow: 'BoardDuel アリーナ · 無料',
      quick_play: 'AIと対戦',
      all_modes: 'すべてのモード',
      lobby_float_a: 'フレンドルーム開放中',
      free_noreg: '無料 · 登録不要',
      choose_duel: '対戦モードを選ぶ',
      choose_duel_sub: 'カードをタップするとすぐに対局が始まります。',
      start_cta: '対局開始',
      lb_title: '週間ランキング',
      chip_ai: '3段階 · 即開始',
      chip_friend: '招待リンク · コード',
      chip_pass: '同画面 · 2人対戦',
      chip_master: '上級AI · 本気',
      chip_tournament: '大会ハブ',
      chip_ranked: 'レート戦 · Elo',
      search_aria: 'ボードを検索',
      random_aria: 'ランダムにボードを開く',
      yellow_h2: 'デイリーボードとランキング',
      yellow_sub: '毎日3つのおすすめボード、実際のプレイヤー順位、ショップで使えるコイン。',
      soon_note: '開発中のモードのため、まだプレイできません',
      lb_no_feed: 'リアルタイムランキングは公式サイトで更新されます（プレビュー域では未接続）。'
    },
    es: {
      home_h1_a: 'Clásicos de mesa.',
      home_h1_b: 'Duelos al instante.',
      home_sub: 'Ocho clásicos de estrategia en un patio luminoso. Rete a un amigo con un código de sala o afila tu juego contra la IA: gratis y al instante.',
      hero_badge: '8 clásicos · Salas 1v1 gratis',
      play_chess: 'Jugar Ajedrez',
      browse_all: 'Ver los 8 juegos',
      trust_1: 'Siempre gratis',
      trust_2: 'Sin descargas ni registro',
      trust_3: 'Móvil, tableta y PC',
      friend_h2: 'Duela con un amigo. Ahora.',
      friend_sub: 'Elige un juego y comparte el enlace o el código de 6 caracteres.',
      rail_chip: 'Salas 1v1 abiertas',
      open_lobby: 'Abrir sala →',
      step1_t: 'Elige tu juego',
      step1_b: 'Del Ajedrez profundo al Gomoku o Conecta 4 en minutos.',
      step2_t: 'Comparte el código',
      step2_b: 'Crea una sala de amigos y envía el enlace o el código de 6 caracteres.',
      step3_t: 'Juega y revancha',
      step3_b: 'Reloj integrados y revancha con un toque.',
      dir_title: 'Encuentra tu próximo tablero',
      dir_sub: 'Cada portada abre el vestíbulo de modos: IA, amigos y partida en un dispositivo.',
      filter_all: 'Todos',
      filter_fast: 'Partidas rápidas',
      filter_strategy: 'Estrategia',
      filter_1v1: 'Duelo 1v1',
      search_ph: 'Buscar juegos… (ej. chess, ajedrez)',
      empty_t: 'No hay juegos que coincidan',
      empty_p: 'Prueba otra palabra o restablece los filtros.',
      reset_filters: 'Restablecer',
      other_cat_t: '¿Quieres probar otra categoría?',
      games_unit: 'juegos',
      lobby_eyebrow: 'Arena BoardDuel · Gratis',
      quick_play: 'Jugar vs IA',
      all_modes: 'Ver modos',
      lobby_float_a: 'Salas de amigos abiertas',
      free_noreg: 'Gratis · Sin registro',
      choose_duel: 'Elige tu modo de juego',
      choose_duel_sub: 'Toca una tarjeta para jugar esa partida al instante.',
      start_cta: 'Empezar partida',
      lb_title: 'Clasificación semanal',
      chip_ai: '3 niveles · Al instante',
      chip_friend: 'Enlace · Código',
      chip_pass: 'Misma pantalla · 2J',
      chip_master: 'IA experta',
      chip_tournament: 'Torneo · Hub',
      chip_ranked: 'Clasificatoria · Elo',
      search_aria: 'Buscar juegos',
      random_aria: 'Abrir un juego al azar',
      yellow_h2: 'Tableros diarios y tu liga',
      yellow_sub: 'Tres tableros que rotan cada día, clasificaciones reales y monedas para la tienda.',
      soon_note: 'Aún en desarrollo, todavía no disponible',
      lb_no_feed: 'La clasificación en vivo funciona en el sitio oficial; la vista previa no tiene datos.'
    },
    fr: {
      home_h1_a: 'Grands classiques.',
      home_h1_b: 'Duels immédiats.',
      home_sub: 'Huit jeux de stratégie intemporels dans une aire de jeu lumineuse. Défiez un ami avec un code de salon ou affûtez votre tactique contre l\'IA — gratuit et immédiat.',
      hero_badge: '8 classiques · Salons 1v1 gratuits',
      play_chess: 'Jouer aux Échecs',
      browse_all: 'Voir les 8 jeux',
      trust_1: 'Gratuit pour toujours',
      trust_2: 'Sans téléchargement ni inscription',
      trust_3: 'Mobile, tablette et PC',
      friend_h2: 'Défiez un ami. Maintenant.',
      friend_sub: 'Choisissez un jeu, partagez le lien ou le code à 6 caractères — c\'est parti.',
      rail_chip: 'Salons 1v1 ouverts',
      open_lobby: 'Ouvrir le lobby →',
      step1_t: 'Choisissez votre jeu',
      step1_b: 'Des Échecs au Go, du Gomoku ou du Puissance 4 en quelques minutes.',
      step2_t: 'Partagez le code',
      step2_b: 'Créez un salon entre amis et envoyez le lien ou le code à 6 caractères.',
      step3_t: 'Jouez et rejouez',
      step3_b: 'Pendules intégrées et revanche en un clic.',
      dir_title: 'Trouvez votre prochain plateau',
      dir_sub: 'Chaque couverture ouvre le lobby des modes : IA, amis ou écran partagé.',
      filter_all: 'Tous',
      filter_fast: 'Parties rapides',
      filter_strategy: 'Stratégie',
      filter_1v1: 'Duel 1v1',
      search_ph: 'Rechercher un jeu… (ex. échecs, go)',
      empty_t: 'Aucun jeu ne correspond',
      empty_p: 'Essayez un autre mot-clé ou réinitialisez les filtres.',
      reset_filters: 'Réinitialiser',
      other_cat_t: 'Envie d\'autre chose ?',
      games_unit: 'jeux',
      lobby_eyebrow: 'Arène BoardDuel · Gratuit',
      quick_play: 'Jouer vs IA',
      all_modes: 'Tous les modes',
      lobby_float_a: 'Salons d\'amis ouverts',
      free_noreg: 'Gratuit · Sans inscription',
      choose_duel: 'Choisissez votre duel',
      choose_duel_sub: 'Touchez une carte pour lancer immédiatement cette partie.',
      start_cta: 'Lancer la partie',
      lb_title: 'Classement hebdo',
      chip_ai: '3 niveaux · Immédiat',
      chip_friend: 'Invitation · Code',
      chip_pass: 'Même écran · 2J',
      chip_master: 'IA difficile',
      chip_tournament: 'Tournoi · Hub',
      chip_ranked: 'Classé · Elo',
      search_aria: 'Rechercher des jeux',
      random_aria: 'Ouvrir un jeu au hasard',
      yellow_h2: 'Plateaux du jour et classement',
      yellow_sub: 'Trois plateaux renouvelés chaque jour, un vrai classement et des pièces à dépenser.',
      soon_note: 'Encore en développement, pas encore ouvert',
      lb_no_feed: 'Le classement en direct fonctionne sur le site officiel ; l’aperçu n’a pas de données.'
    },
    de: {
      home_h1_a: 'Klassische Spiele.',
      home_h1_b: 'Sofortige Duelle.',
      home_sub: 'Acht zeitlose Strategiespiele auf einem hellen Spielplatz. Fordere Freunde mit einem Raumcode heraus oder trainiere gegen die KI — kostenlos und sofort im Browser.',
      hero_badge: '8 Klassiker · Kostenlose 1v1-Räume',
      play_chess: 'Schach spielen',
      browse_all: 'Alle 8 Spiele ansehen',
      trust_1: 'Für immer kostenlos',
      trust_2: 'Kein Download, keine Anmeldung',
      trust_3: 'Handy, Tablet & PC',
      friend_h2: 'Fordere einen Freund heraus.',
      friend_sub: 'Wähle ein Spiel und teile den Link oder den 6-stelligen Code.',
      rail_chip: '1v1-Räume geöffnet',
      open_lobby: 'Lobby öffnen →',
      step1_t: 'Spiel aussuchen',
      step1_b: 'Von Schach und Go bis zu schnellen Runden Gomoku und Vier gewinnt.',
      step2_t: 'Code teilen',
      step2_b: 'Freundesraum erstellen und Link oder Code schicken.',
      step3_t: 'Spielen & Revanche',
      step3_b: 'Uhren und Rematch per Klick halten das Duell in Gang.',
      dir_title: 'Finde dein nächstes Spiel',
      dir_sub: 'Jedes Cover öffnet die Modus-Lobby — KI, Freunde oder Pass & Play.',
      filter_all: 'Alle',
      filter_fast: 'Kurze Runden',
      filter_strategy: 'Strategie',
      filter_1v1: '1v1 Duell',
      search_ph: 'Spiele suchen… (z. B. Schach, Go)',
      empty_t: 'Keine passenden Spiele gefunden',
      empty_p: 'Versuche ein anderes Wort oder setze die Filter zurück.',
      reset_filters: 'Filter zurücksetzen',
      other_cat_t: 'Lust auf etwas anderes?',
      games_unit: 'Spiele',
      lobby_eyebrow: 'BoardDuel Arena · Kostenlos',
      quick_play: 'Gegen KI spielen',
      all_modes: 'Alle Modi',
      lobby_float_a: 'Freundesräume offen',
      free_noreg: 'Kostenlos · Ohne Anmeldung',
      choose_duel: 'Wähle deinen Modus',
      choose_duel_sub: 'Tippe auf eine Karte, um die Partie sofort zu starten.',
      start_cta: 'Spiel starten',
      lb_title: 'Wochenrangliste',
      chip_ai: '3 Stufen · Sofort',
      chip_friend: 'Link · Raumcode',
      chip_pass: 'Ein Screen · 2P',
      chip_master: 'Starke KI',
      chip_tournament: 'Turnier-Hub',
      chip_ranked: 'Wertung · Elo',
      search_aria: 'Spiele suchen',
      random_aria: 'Zufälliges Spiel öffnen',
      yellow_h2: 'Tagesbretter & deine Leiter',
      yellow_sub: 'Drei wechselnde Spiele pro Tag, echte Ranglisten und Münzen für den Shop.',
      soon_note: 'Noch in Entwicklung, noch nicht verfügbar',
      lb_no_feed: 'Die Live-Rangliste läuft auf der offiziellen Website — die Vorschau hat keine Rankings.'
    }
  };

  var SLUGS = ['chess', 'xiangqi', 'go', 'gomoku', 'reversi', 'checkers', 'connect4', 'tictactoe'];

  function curLang() {
    var l = '';
    try {
      if (window.i18n && window.i18n.getLang) l = window.i18n.getLang();
    } catch (e) {}
    if (!l) l = (document.documentElement.getAttribute('lang') || 'en');
    l = String(l).toLowerCase();
    if (l.indexOf('zh') === 0) return 'zh';
    var base = l.split('-')[0];
    return DICT[base] ? base : 'en';
  }

  function t(key) {
    var d = DICT[curLang()] || DICT.en;
    return d[key] || DICT.en[key] || key;
  }

  function applyPgDict() {
    var nodes = document.querySelectorAll('[data-pg-text]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-pg-text');
      if (k) nodes[i].textContent = t(k);
    }
    var phs = document.querySelectorAll('[data-pg-ph]');
    for (var j = 0; j < phs.length; j++) {
      var pk = phs[j].getAttribute('data-pg-ph');
      if (pk) phs[j].setAttribute('placeholder', t(pk));
    }
    var sBtn = document.querySelector('.js-focus-search');
    if (sBtn) {
      sBtn.setAttribute('aria-label', t('search_aria'));
      sBtn.setAttribute('title', t('search_aria'));
    }
    var rBtn = document.querySelector('.js-random');
    if (rBtn) {
      rBtn.setAttribute('aria-label', t('random_aria'));
      rBtn.setAttribute('title', t('random_aria'));
    }
  }

  /* ---- Lobby mode card selection & start bar ---- */
  var selectedCard = null;

  function syncStartBar() {
    if (!selectedCard) return;
    var nameEl = document.getElementById('pgStartName');
    var chipEl = document.getElementById('pgStartChip');
    var swatch = document.getElementById('pgStartSwatch');
    var startBtn = document.getElementById('pgLobbyStartBtn');
    var cardName = selectedCard.querySelector('.mc-name');
    var cardChipKeyNode = selectedCard.querySelector('.mc-chip [data-pg-text]');
    if (nameEl && cardName) nameEl.textContent = cardName.textContent || cardName.innerText || '';
    if (chipEl) {
      if (cardChipKeyNode) {
        var ck = cardChipKeyNode.getAttribute('data-pg-text');
        if (ck) {
          chipEl.setAttribute('data-pg-text', ck);
          chipEl.textContent = t(ck);
        }
      } else {
        chipEl.textContent = '';
      }
    }
    if (swatch) swatch.style.background = selectedCard.getAttribute('data-color') || '#7ef5d8';
    if (startBtn) {
      var href = selectedCard.getAttribute('href');
      if (href) startBtn.setAttribute('href', href);
      startBtn.setAttribute('data-mode', selectedCard.getAttribute('data-mode') || '');
    }
  }

  function selectCard(card) {
    var cards = document.querySelectorAll('.mode-grid .mode-card');
    for (var i = 0; i < cards.length; i++) {
      cards[i].classList.toggle('is-selected', cards[i] === card);
    }
    selectedCard = card;
    syncStartBar();
  }

  function initLobbyCards() {
    var cards = document.querySelectorAll('.mode-grid .mode-card');
    if (!cards.length) return;
    for (var i = 0; i < cards.length; i++) {
      (function (card) {
        if (card.classList.contains('is-selected')) selectedCard = card;
        card.addEventListener('click', function (e) {
          if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          // Direct entry: let the native <a class="mode-card" href="..."> navigate into the mode.
          selectCard(card);
        });
      })(cards[i]);
    }
    if (!selectedCard) selectedCard = cards[0];
    syncStartBar();
  }

  /* ---- Home directory filter & search ---- */
  var activeFilter = 'all';

  function applyDirectoryFilter() {
    var grid = document.getElementById('pgAllGamesGrid');
    if (!grid) return;
    var input = document.getElementById('pgSearchInput');
    var q = ((input && input.value) || '').trim().toLowerCase();
    var tiles = grid.querySelectorAll('.game-tile');
    var shown = 0;
    for (var i = 0; i < tiles.length; i++) {
      var el = tiles[i];
      var tags = (el.getAttribute('data-tags') || '').split(/\s+/);
      var kw = (el.getAttribute('data-kw') || '') + ' ' + (el.textContent || '');
      var okTag = activeFilter === 'all' || tags.indexOf(activeFilter) !== -1;
      var okQ = !q || kw.toLowerCase().indexOf(q) !== -1;
      var show = okTag && okQ;
      el.hidden = !show;
      el.style.display = show ? '' : 'none';
      if (show) shown++;
    }
    var empty = document.getElementById('pgEmptyState');
    if (empty) empty.style.display = shown === 0 ? '' : 'none';
  }

  function setFilter(f) {
    activeFilter = f;
    var tabs = document.querySelectorAll('.ftab[data-filter]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-filter') === f ? 'true' : 'false');
    }
    applyDirectoryFilter();
  }

  function initDirectory() {
    var tabs = document.querySelectorAll('.ftab[data-filter]');
    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { setFilter(btn.getAttribute('data-filter') || 'all'); });
      })(tabs[i]);
    }
    var input = document.getElementById('pgSearchInput');
    if (input) input.addEventListener('input', applyDirectoryFilter);
    var reset = document.getElementById('pgResetFilters');
    if (reset) {
      reset.addEventListener('click', function () {
        if (input) input.value = '';
        setFilter('all');
      });
    }
  }

  function initNavActions() {
    var searchBtns = document.querySelectorAll('.js-focus-search');
    for (var i = 0; i < searchBtns.length; i++) {
      searchBtns[i].addEventListener('click', function () {
        var input = document.getElementById('pgSearchInput');
        var section = document.getElementById('all-games');
        if (section && section.scrollIntoView) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (input) setTimeout(function () { input.focus({ preventScroll: true }); }, 350);
      });
    }
    var randBtns = document.querySelectorAll('.js-random');
    for (var j = 0; j < randBtns.length; j++) {
      randBtns[j].addEventListener('click', function () {
        var slug = SLUGS[Math.floor(Math.random() * SLUGS.length)];
        var lang = curLang();
        location.href = '/games/' + slug + '/lobby/' + (lang !== 'en' ? '?lang=' + lang : '');
      });
    }
    var railBtns = document.querySelectorAll('.rail-btn[data-rail-target]');
    for (var k = 0; k < railBtns.length; k++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var target = document.getElementById(btn.getAttribute('data-rail-target') || '');
          if (!target) return;
          var dir = btn.getAttribute('data-dir') === 'prev' ? -1 : 1;
          target.scrollBy({ left: dir * Math.max(220, target.clientWidth * 0.72), behavior: 'smooth' });
        });
      })(railBtns[k]);
    }
  }

  function checkLbFallback() {
    var sub = document.getElementById('lbSub');
    if (!sub) return;
    var rows = document.getElementById('lbRows');
    if (rows && rows.querySelector('.wrow')) return;
    var isFlagged = sub.getAttribute('data-pg-lb-fallback') === '1';
    var txt = sub.textContent || '';
    var looksLoading = /loading|正在加载|読み込み|Cargando|Chargement|Laden/i.test(txt);
    if (isFlagged || looksLoading) {
      sub.setAttribute('data-pg-lb-fallback', '1');
      sub.setAttribute('data-i18n-skip', '');
      sub.removeAttribute('data-i18n');
      sub.textContent = t('lb_no_feed');
    }
  }

  function refreshAll() {
    applyPgDict();
    syncStartBar();
    checkLbFallback();
  }

  function boot() {
    applyPgDict();
    initNavActions();
    initDirectory();
    initLobbyCards();
    var delays = [1200, 2500, 4500, 8000, 12000];
    for (var i = 0; i < delays.length; i++) setTimeout(checkLbFallback, delays[i]);
  }
  window.addEventListener('i18n:ready', function () { setTimeout(refreshAll, 0); });
  window.addEventListener('i18n:change', function () { setTimeout(refreshAll, 0); });
  window.addEventListener('language-changed', function () { setTimeout(refreshAll, 0); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
