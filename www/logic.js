/* Gourde pixel : logique pure (sans DOM), testée par `npm test`.
   Navigateur : window.GP ; Node : require('./www/logic.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kit/modules/saison.js'));
  else root.GP = factory(root.XS);
})(typeof self !== 'undefined' ? self : this, function (XS) {
  'use strict';

  const APP = 'gourde-pixel';
  const VERSION = '0.1.13';
  const STORE_KEY = 'gp_v1';
  const LOG_MAX = 200;
  const GOAL_MIN = 500, GOAL_MAX = 5000, GOAL_DEFAULT = 1500;
  const GLASSES = [150, 250, 330, 500];
  const PRICES = ['1,99 €', '2,99 €', '3,99 €'];
  const INTERVALS = [0, 60, 90, 120]; // minutes, 0 = rappels coupés

  /** Date locale au format AAAA-MM-JJ (jamais d'heure dans les données). */
  function dayKey(d) {
    d = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function addDays(key, n) {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d + n));
  }

  function clampGoal(ml) {
    ml = Math.round(Number(ml) / 50) * 50;
    if (!Number.isFinite(ml)) return GOAL_DEFAULT;
    return Math.min(GOAL_MAX, Math.max(GOAL_MIN, ml));
  }

  function randomPrice(rnd) {
    rnd = rnd || Math.random;
    return PRICES[Math.floor(rnd() * PRICES.length) % PRICES.length];
  }

  function freshState(rnd) {
    return {
      v: 1,
      goal: GOAL_DEFAULT,
      days: {},          // { 'AAAA-MM-JJ': { ml, goal } }
      today: [],         // verres du jour (ml), pour annuler
      base: 0,           // ml déjà comptés ce jour avant la liste today (retour d'horloge)
      todayKey: dayKey(),
      skin: 'goutte',
      saisonVue: '',     // dernière saison où le skin de saison a été mis (ex. 'noel-2026')
      avantSaison: '',   // skin gratuit à remettre à la fin de la saison
      reminder: 0,
      price: randomPrice(rnd), // prix testé, tiré une fois par appareil (mode mesure)
      log: [],
      rated: '',         // jour de la dernière note fun
      door: '',          // vote porte mystère ('oui' | 'non' | '')
      labo: true         // Labo actif (mesures locales) ; coupable dans les réglages
    };
  }

  /** Lit un état sauvegardé et répare tout champ manquant ou faux. */
  function loadState(raw, rnd) {
    const s = freshState(rnd);
    let o = null;
    try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return s;
    if (o.goal != null) s.goal = clampGoal(o.goal);
    if (o.days && typeof o.days === 'object') {
      for (const k of Object.keys(o.days)) {
        const v = o.days[k];
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && Number.isFinite(v.ml) && v.ml >= 0)
          s.days[k] = { ml: Math.min(v.ml, 20000), goal: clampGoal(v.goal || s.goal) };
      }
    }
    if (Array.isArray(o.today)) s.today = o.today.filter(n => Number.isFinite(n) && n > 0 && n <= 2000);
    if (typeof o.todayKey === 'string') s.todayKey = o.todayKey;
    if (Number.isFinite(o.base) && o.base > 0 && o.base <= 20000) s.base = o.base;
    if (SKINS.some(k => k.id === o.skin)) s.skin = o.skin;
    if (typeof o.saisonVue === 'string') s.saisonVue = o.saisonVue;
    if (SKINS.some(k => k.id === o.avantSaison && !k.saison)) s.avantSaison = o.avantSaison;
    if (INTERVALS.includes(o.reminder)) s.reminder = o.reminder;
    if (PRICES.includes(o.price)) s.price = o.price;
    if (Array.isArray(o.log)) s.log = o.log.filter(e => e && typeof e.type === 'string').slice(-LOG_MAX);
    if (typeof o.rated === 'string') s.rated = o.rated;
    if (o.door === 'oui' || o.door === 'non') s.door = o.door;
    if (o.labo === false) s.labo = false;
    return s;
  }

  /** Passage à un nouveau jour : on archive les verres et on repart de zéro. */
  function rollover(s, now) {
    const k = dayKey(now);
    if (s.todayKey !== k) {
      s.today = [];
      s.todayKey = k;
      // si on revient sur un jour déjà rempli (horloge reculée, fuseau), on garde son total
      s.base = s.days[k] ? s.days[k].ml : 0;
    }
    return s;
  }

  function todayMl(s) {
    return (s.base || 0) + s.today.reduce((a, b) => a + b, 0);
  }

  function syncToday(s) {
    s.days[s.todayKey] = { ml: todayMl(s), goal: s.goal };
    if (s.days[s.todayKey].ml === 0) delete s.days[s.todayKey];
  }

  function drink(s, ml, now) {
    rollover(s, now);
    ml = Math.round(Number(ml));
    if (!(ml > 0 && ml <= 2000)) return s;
    s.today.push(ml);
    syncToday(s);
    return s;
  }

  function undo(s, now) {
    rollover(s, now);
    s.today.pop();
    syncToday(s);
    return s;
  }

  function setGoal(s, ml) {
    s.goal = clampGoal(ml);
    if (s.days[s.todayKey]) s.days[s.todayKey].goal = s.goal;
    return s;
  }

  /** Niveau de remplissage 0..1 (plafonné à 1). */
  function level(s) {
    return Math.min(1, todayMl(s) / s.goal);
  }

  /** Humeur de la bestiole selon le niveau. */
  function mood(lv) {
    if (lv >= 1) return 'radieuse';
    if (lv >= 0.6) return 'contente';
    if (lv >= 0.25) return 'tranquille';
    return 'assoiffee';
  }

  function reached(s, k) {
    const d = s.days[k];
    return !!d && d.ml >= d.goal;
  }

  /** Série de jours d'objectif atteint, en comptant aujourd'hui s'il est atteint, sinon jusqu'à hier. */
  function streak(s, now) {
    let k = dayKey(now);
    if (!reached(s, k)) k = addDays(k, -1);
    let n = 0;
    while (reached(s, k) && n < 3650) { n++; k = addDays(k, -1); }
    return n;
  }

  /** Les 7 derniers jours (le plus ancien d'abord). */
  function week(s, now) {
    const t = dayKey(now), out = [];
    for (let i = 6; i >= 0; i--) {
      const k = addDays(t, -i), d = s.days[k];
      out.push({ k, ml: d ? d.ml : 0, goal: d ? d.goal : s.goal });
    }
    return out;
  }

  /** Journal local anonyme, plafonné, daté au jour près. */
  function logEvent(s, type, data, now) {
    if (s.labo === false) return s;
    s.log.push(Object.assign({ t: dayKey(now), type }, data || {}));
    if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
    return s;
  }

  /** Export au format commun xlndr-feedback/v1. Aucun identifiant durable. */
  function feedbackExport(s, plateforme, now, rnd) {
    rnd = rnd || Math.random;
    const lot = Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0');
    const jours = Object.keys(s.days);
    return {
      schema: 'xlndr-feedback/v1',
      app: APP, version: VERSION, plateforme: plateforme || 'web',
      lot, envoye_le: dayKey(now),
      resume: {
        jours_suivis: jours.length,
        jours_objectif_atteint: jours.filter(k => reached(s, k)).length,
        objectif_ml: s.goal,
        rappels_min: s.reminder,
        prix_teste: s.price
      },
      evenements: s.log.slice()
    };
  }

  function feedbackSummary(ex) {
    const c = t => ex.evenements.filter(e => e.type === t).length;
    return 'Gourde pixel ' + ex.version + ' · ' + ex.resume.jours_suivis + ' jour(s) suivi(s), ' +
      ex.resume.jours_objectif_atteint + ' objectif(s) atteint(s)\n' +
      'Labo : ' + c('note_fun') + ' note(s), ' + c('porte_mystere') + ' vote(s), ' + c('paywall') + ' clic(s) offre\n' +
      'Aucun nom, aucune heure, aucun identifiant. Merci !';
  }

  /** Bestioles : la première est gratuite, les autres sont l'offre « à vie » (mode mesure). */
  const SKINS = [
    { id: 'goutte', nom: 'Gloup', libre: true, corps: '#bfe9ff', ombre: '#7cc4ec', eau: '#3d8bff', eau2: '#79b8ff' },
    { id: 'menthe', nom: 'Menthol', libre: false, corps: '#c9f5d9', ombre: '#83d6a3', eau: '#1fae8a', eau2: '#5fd8b5' },
    { id: 'peche', nom: 'Pêchou', libre: false, corps: '#ffd9c2', ombre: '#f2a582', eau: '#ff7d6b', eau2: '#ffab9b' },
    { id: 'nuit', nom: 'Minuit', libre: false, corps: '#cfc6ff', ombre: '#9a8cf0', eau: '#5a3df0', eau2: '#8f7bff' },
    { id: 'citron', nom: 'Zesty', libre: false, corps: '#fff3a8', ombre: '#ecd25b', eau: '#f0a500', eau2: '#ffc94a' },
    { id: 'noel', nom: 'Noël', libre: true, saison: 'noel', bonnet: true, corps: '#f4fbff', ombre: '#c9dbef', eau: '#3d8bff', eau2: '#79b8ff' }
  ];

  /**
   * Bestiole sur une grille 32×32, construite par formes (pas de sprite copié).
   * Rend une liste de pixels { x, y, c } où c est un nom de teinte.
   */
  function sprite(lv, md, frame) {
    const W = 32, H = 32, px = [];
    const cx = 15.5, cy = 19, rx = 12.6, ry = 10.8;
    const inBody = (x, y) => {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) return true;
      // petites oreilles rondes
      for (const ox of [9.5, 21.5]) { const ex = (x - ox) / 2.6, ey = (y - 7.2) / 2.6; if (ex * ex + ey * ey <= 1) return true; }
      // pieds
      if (y >= 30 && ((x >= 8 && x <= 11) || (x >= 20 && x <= 23))) return true;
      return false;
    };
    const grid = [];
    for (let y = 0; y < H; y++) { grid.push([]); for (let x = 0; x < W; x++) grid[y].push(inBody(x, y)); }
    const top = 9, bottom = 29;
    const wl = Math.round(bottom - lv * (bottom - top + 1)); // ligne d'eau
    const wave = frame % 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (grid[y][x]) {
        let c = 'corps';
        const edge = !grid[y][x + 1] || !grid[y + 1] || !grid[y + 1][x] || (!grid[y + 1][x + 1] && x > cx);
        if (edge) c = 'ombre';
        if (lv > 0 && y > wl) c = 'eau';
        else if (lv > 0 && y === wl && (x + wave) % 3 !== 0 && y <= bottom) c = 'eau2';
        px.push({ x, y, c });
      } else {
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy] && grid[y + dy][x + dx]);
        if (n) px.push({ x, y, c: 'contour' });
      }
    }
    // reflet (brillance en haut à gauche, en deux traits)
    px.push({ x: 6, y: 12, c: 'reflet' }, { x: 7, y: 11, c: 'reflet' }, { x: 8, y: 11, c: 'reflet' }, { x: 5, y: 13, c: 'reflet' }, { x: 5, y: 14, c: 'reflet' });
    // yeux (3 px de large)
    const blink = frame % 12 === 11;
    const eyes = [[9, 16], [19, 16]];
    for (const [ex, ey] of eyes) {
      if (md === 'radieuse' || blink) {
        px.push({ x: ex, y: ey + 2, c: 'contour' }, { x: ex + 1, y: ey + 1, c: 'contour' }, { x: ex + 2, y: ey + 1, c: 'contour' }, { x: ex + 3, y: ey + 2, c: 'contour' });
      } else if (md === 'assoiffee') {
        for (let i = 0; i < 4; i++) px.push({ x: ex + i, y: ey + 2, c: 'contour' });
        px.push({ x: ex, y: ey + 1, c: 'contour' });
      } else {
        const ox = ex > 15 ? ex + 1 : ex; // miroir exact de l'œil gauche
        for (let dx = 0; dx < 3; dx++) for (let dy = 0; dy < 4; dy++) px.push({ x: ox + dx, y: ey + dy, c: 'contour' });
        px.push({ x: ox, y: ey, c: 'reflet' }, { x: ox + 1, y: ey + 3, c: 'reflet' });
      }
    }
    // joues
    if (md !== 'assoiffee') px.push({ x: 6, y: 21, c: 'joue' }, { x: 7, y: 21, c: 'joue' }, { x: 8, y: 21, c: 'joue' }, { x: 23, y: 21, c: 'joue' }, { x: 24, y: 21, c: 'joue' }, { x: 25, y: 21, c: 'joue' });
    // bouche
    if (md === 'radieuse') {
      for (let x = 13; x <= 18; x++) px.push({ x, y: 22, c: 'contour' });
      for (let x = 14; x <= 17; x++) px.push({ x, y: 23, c: 'langue' });
      px.push({ x: 14, y: 24, c: 'langue' }, { x: 15, y: 24, c: 'langue' }, { x: 16, y: 24, c: 'langue' });
    } else if (md === 'contente') {
      px.push({ x: 13, y: 21, c: 'contour' }, { x: 14, y: 22, c: 'contour' }, { x: 15, y: 23, c: 'contour' }, { x: 16, y: 23, c: 'contour' }, { x: 17, y: 22, c: 'contour' }, { x: 18, y: 21, c: 'contour' });
    } else if (md === 'tranquille') {
      for (let x = 14; x <= 17; x++) px.push({ x, y: 22, c: 'contour' });
    } else {
      px.push({ x: 13, y: 24, c: 'contour' }, { x: 14, y: 23, c: 'contour' }, { x: 15, y: 22, c: 'contour' }, { x: 16, y: 22, c: 'contour' }, { x: 17, y: 23, c: 'contour' }, { x: 18, y: 24, c: 'contour' });
      // goutte de sueur
      px.push({ x: 27, y: 9, c: 'eau2' }, { x: 26, y: 10, c: 'eau2' }, { x: 27, y: 10, c: 'eau' }, { x: 28, y: 10, c: 'eau' }, { x: 27, y: 11, c: 'eau' }, { x: 28, y: 11, c: 'eau' });
    }
    return px;
  }

  /* ---------- Skins de saison (module commun saison.js) ---------- */
  const saisonOuverte = (k, now) => !k.saison || !!(XS && XS.ouverte(k.saison, now));

  /** Skins proposés à cette date : les skins de saison n'apparaissent que pendant leur saison. */
  function skinsVisibles(now) { return SKINS.filter(k => saisonOuverte(k, now)); }

  /**
   * Début de saison : le skin de saison est mis une fois par an (on garde le skin d'avant).
   * Fin de saison : retour automatique au skin d'avant (gratuit), sinon au skin de base.
   * Renvoie 'debut', 'fin' ou ''.
   */
  // premium (facultatif) : fonction k => bool, vraie si le compte xlndr lab débloque ce skin (règle I-044).
  function appliquerSaison(s, now, premium) {
    const cur = SKINS.find(k => k.id === s.skin);
    if (cur && cur.saison && !saisonOuverte(cur, now)) {
      const av = SKINS.find(k => k.id === s.avantSaison && (k.libre || (premium && premium(k))) && !k.saison);
      s.skin = av ? av.id : 'goutte'; s.avantSaison = '';
      return 'fin';
    }
    const z = XS && XS.active(now);
    const sk = z && SKINS.find(k => k.saison === z);
    if (sk && s.saisonVue !== XS.cle(z, now)) {
      s.saisonVue = XS.cle(z, now);
      if (s.skin !== sk.id) { s.avantSaison = s.skin; s.skin = sk.id; return 'debut'; }
    }
    return '';
  }

  /** Choix d'un skin par la personne (gratuit seulement) : renvoie false si refusé. */
  function choisirSkin(s, id, now, premium) {
    const k = SKINS.find(x => x.id === id);
    if (!k || !(k.libre || (premium && premium(k))) || !saisonOuverte(k, now)) return false;
    if (k.saison) { if (!SKINS.some(x => x.id === s.skin && x.saison)) s.avantSaison = s.skin; }
    else s.avantSaison = '';
    s.skin = id;
    return true;
  }

  /** Raccourci d'icône (appui long, manifeste « shortcuts ») : lit ?action=… et dit quoi faire.
   *  « verre » reprend la taille du dernier verre du jour, sinon 250 ml. */
  function shortcutAction(search, s) {
    let a = '';
    try { a = new URLSearchParams(search || '').get('action') || ''; } catch (e) { return null; }
    if (a === 'verre') {
      const last = s && Array.isArray(s.today) && s.today.length ? s.today[s.today.length - 1] : 0;
      return { type: 'verre', ml: GLASSES.includes(last) ? last : 250 };
    }
    if (a === 'journee') return { type: 'journee' };
    return null;
  }

  return {
    APP, VERSION, STORE_KEY, LOG_MAX, GOAL_MIN, GOAL_MAX, GOAL_DEFAULT, GLASSES, PRICES, INTERVALS, SKINS, skinsVisibles, appliquerSaison, choisirSkin,
    dayKey, addDays, clampGoal, freshState, loadState, rollover, todayMl, drink, undo, setGoal,
    level, mood, streak, week, logEvent, feedbackExport, feedbackSummary, sprite, shortcutAction
  };
});
