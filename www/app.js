/* Gourde pixel : interface. Toute la logique testable est dans logic.js (window.GP). */
(function () {
  'use strict';
  // Socle commun : une bestiole payante est un droit « skin:<id> » (kit/droits.json). Une seule question : XlndrPixous.possede().
  // Il couvre le premium (règle I-044 : une bestiole sortie après la version figée n'est pas incluse), un déblocage en pixous et un avantage offert.
  // Une bestiole verrouillée peut se débloquer en pixous quand son offre est ouverte côté serveur. Sans offre ouverte, la fenêtre de mesure d'avant reste.
  const pxObjet = k => 'skin:' + k.id;
  const pxOffre = k => window.XlndrPixous ? XlndrPixous.offre(pxObjet(k)) : null;
  const pxPossede = k => !!(window.XlndrPixous && XlndrPixous.possede(pxObjet(k)));
  const ACCES = pxPossede;
  const PREMIUM = () => !!(window.XlndrPixous && XlndrPixous.possede('statut:premium')); // la personne a le premium (offre « à vie » inutile) : un droit comme les autres
  const GP = window.GP;
  const $ = id => document.getElementById(id);
  const IS_ANDROID_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const PLATEFORME = IS_ANDROID_APP ? 'android' : 'web';

  let s;
  try { s = GP.loadState(localStorage.getItem(GP.STORE_KEY)); } catch (e) { s = GP.freshState(); }
  const save = () => { try { localStorage.setItem(GP.STORE_KEY, JSON.stringify(s)); } catch (e) { /* stockage plein ou bloqué */ } };
  const log = (type, data) => { GP.logEvent(s, type, data); save(); };

  const COLORS = { contour: '#0b1430', reflet: '#ffffff', joue: '#ff9cc0', langue: '#ff6f8f' };
  const skinOf = id => GP.SKINS.find(k => k.id === id) || GP.SKINS[0];

  function paint(cv, lv, md, frame, skin) {
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 32, 32);
    for (const p of GP.sprite(lv, md, frame)) {
      ctx.fillStyle = COLORS[p.c] || skin[p.c] || '#f0f';
      ctx.fillRect(p.x, p.y, 1, 1);
    }
    if (skin.bonnet && window.XS) XS.dessinerBonnet(ctx, 10, 1, COLORS.contour); // skin de Noël
  }

  // Skin de saison : ambiance (guirlande, neige, couleurs) liée au skin choisi.
  const SAISON_OPTS = { vars: { '--bg': '#0f2433', '--pink': '#e8394a', '--sky': '#d7f0ff' },
    fond: 'radial-gradient(circle at 50% 25%,#2c5a4a 0,#0f2433 65%) fixed', theme: '#0f2433' };
  // L'ambiance du skin de Noël est tenue par l'app (XS.reserver) : le kit des thèmes ne l'éteint pas. Dès que le skin change, la main revient au kit.
  let ambianceApp = false;
  function appliquerAmbiance() {
    if (!window.XS) return;
    const k = skinOf(s.skin);
    if (k.saison && XS.ouverte(k.saison)) { XS.reserver(true); ambianceApp = true; XS.ambiance(k.saison, SAISON_OPTS); }
    else if (ambianceApp) { // rend la main au kit : il rallume son propre décor de saison s'il y en a un
      ambianceApp = false; XS.reserver(false); XS.ambiance(null, SAISON_OPTS);
      if (window.XK && XK.rafraichir) XK.rafraichir();
    }
  }
  function saison() {
    const r = GP.appliquerSaison(s, undefined, k => pxPossede(k) || !!(window.XlndrCompte && XlndrCompte.etat().rendu));
    if (r) { save(); log('skin_saison', { skin: s.skin, auto: r }); }
    appliquerAmbiance();
    return r;
  }

  const SAY = {
    assoiffee: ['J’ai la gorge sèche…', 'Un petit verre ?', 'Gloup a soif !'],
    tranquille: ['Ça glougloute doucement.', 'On continue ?', 'Pas mal, pas mal.'],
    contente: ['Je me sens pétillante !', 'Encore un peu !', 'Ça clapote bien.'],
    radieuse: ['Objectif atteint, champion·ne !', 'Je suis pleine à ras bord !', 'GLOUP GLOUP HOURRA !']
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];

  let frame = 0, lastMood = '';
  function render() {
    GP.rollover(s);
    const lv = GP.level(s), md = GP.mood(lv), ml = GP.todayMl(s);
    paint($('pet'), lv, md, frame, skinOf(s.skin));
    if (md !== lastMood) { $('say').textContent = pick(SAY[md]); lastMood = md; }
    $('ml').textContent = ml;
    $('goalTxt').textContent = s.goal;
    $('fill').style.width = Math.round(lv * 100) + '%';
    const st = GP.streak(s);
    $('streak').textContent = '🔥 ' + st + ' j';
    $('streak').setAttribute('aria-label', 'Série : ' + st + ' jour(s) d’affilée à l’objectif');
    $('meterTxt').textContent = ml + ' ml bus sur ' + s.goal + ' ml (' + Math.round(lv * 100) + ' %)';
    $('undo').disabled = s.today.length === 0;
    $('remindTxt').textContent = s.reminder ? 'Rappel toutes les ' + fmtMin(s.reminder) + ' (app ouverte).' : '';
  }
  const fmtMin = m => m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) : (m / 60) + ' h';

  setInterval(() => { frame++; paint($('pet'), GP.level(s), GP.mood(GP.level(s)), frame, skinOf(s.skin)); }, 450);
  // changement de jour pendant que l'app est ouverte
  setInterval(() => { const k = s.todayKey; GP.rollover(s); if (k !== s.todayKey) { save(); saison(); render(); renderStats(); planReminder(); } }, 60000);

  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // Mesure anonyme (totaux de la semaine, module commun XlndrLabo) : rien si le Labo est coupé.
  function mesure(k) { if (window.XlndrLabo && s.labo !== false) XlndrLabo.compter(k); }
  // Labo déjà coupé : on efface les totaux en attente et on ne compte plus.
  if (s.labo === false && window.XlndrLabo) XlndrLabo.choisir(false);

  function addDrink(ml) {
    mesure('verres');
    const before = GP.level(s);
    GP.drink(s, ml); save();
    lastMood = ''; render();
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(30);
    if (GP.todayMl(s) > 5000 && GP.todayMl(s) - ml <= 5000) toast('Plus de 5 litres aujourd’hui : vérifie que ce n’est pas une erreur (Annuler).');
    if (before < 1 && GP.level(s) >= 1) {
      if (!s.log.some(e => e.type === 'objectif' && e.t === GP.dayKey())) { log('objectif', { valeur: s.goal }); mesure('objectif'); }
      toast('Objectif atteint ! 🎉');
      maybeRate();
    }
    planReminder();
  }

  // Verres
  for (const g of GP.GLASSES) {
    const b = document.createElement('button');
    b.className = 'btn sky'; b.textContent = g + ' ml';
    b.onclick = () => addDrink(g);
    $('glasses').appendChild(b);
  }
  $('undo').onclick = () => { const v = s.today[s.today.length - 1]; GP.undo(s); save(); lastMood = ''; render(); if (v) toast('Verre de ' + v + ' ml annulé'); };
  $('custom').onclick = () => open('m-custom');
  $('customForm').onsubmit = e => {
    e.preventDefault();
    const v = Number($('customMl').value);
    if (Number.isInteger(v) && v >= 10 && v <= 2000) { close('m-custom'); addDrink(v); } else toast('Un nombre entier entre 10 et 2000 ml');
  };
  $('pet').onclick = () => { $('say').textContent = pick(SAY[GP.mood(GP.level(s))]); };
  $('pet').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('pet').onclick(); } };

  // Onglets
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
    document.querySelectorAll('nav button').forEach(x => { x.classList.toggle('on', x === b); if (x === b) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    for (const t of ['home', 'stats', 'set']) $('s-' + t).hidden = t !== b.dataset.tab;
    if (b.dataset.tab === 'stats') renderStats();
    window.scrollTo(0, 0);
  });

  // Suivi
  const JOURS = ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'];
  function renderStats() {
    const w = GP.week(s), max = Math.max(...w.map(d => Math.max(d.ml, d.goal)), 1);
    $('week').innerHTML = '';
    w.forEach((d, i) => {
      const col = document.createElement('div');
      const bar = document.createElement('b');
      bar.style.height = Math.round(d.ml / max * 80) + 'px';
      if (d.ml >= d.goal) bar.className = 'ok';
      const [y, m, dd] = d.k.split('-').map(Number);
      const lab = document.createElement('span');
      lab.textContent = JOURS[new Date(y, m - 1, dd).getDay()];
      if (i === 6) lab.className = 'today';
      col.title = d.k + ' : ' + d.ml + ' ml';
      col.setAttribute('role', 'img');
      col.setAttribute('aria-label', lab.textContent + ' ' + dd + ' : ' + d.ml + ' ml' + (d.ml >= d.goal ? ', objectif atteint' : ''));
      col.append(bar, lab);
      $('week').appendChild(col);
    });
    const ok = w.filter(d => d.ml >= d.goal).length;
    const moy = Math.round(w.reduce((a, d) => a + d.ml, 0) / 7);
    $('statTxt').textContent = ok + ' jour(s) sur 7 à l’objectif · moyenne ' + moy + ' ml par jour · série : ' + GP.streak(s) + ' jour(s).';
    $('skins').innerHTML = '';
    for (const k of GP.skinsVisibles()) {
      const d = document.createElement('button');
      d.className = 'skin' + (s.skin === k.id ? ' on' : '');
      const ouvert = k.libre || ACCES(k), px = ouvert ? null : pxOffre(k);
      d.setAttribute('aria-label', k.nom + (ouvert ? '' : px ? ' (verrouillée, ' + px.prix + ' pixous)' : ' (verrouillée)'));
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; cv.className = 'px';
      paint(cv, 0.55, 'contente', 0, k);
      d.append(cv, document.createTextNode(k.nom));
      if (!ouvert) { const l = document.createElement('span'); l.className = 'lock'; l.textContent = px ? '🔒 ' + px.prix : '🔒'; d.appendChild(l); }
      d.onclick = () => {
        if (GP.choisirSkin(s, k.id, undefined, ACCES)) { save(); if (k.saison) log('skin_saison', { skin: k.id, auto: '' }); appliquerAmbiance(); renderStats(); render(); }
        else if (px) XlndrPixous.debloquer(pxObjet(k)).then(ok => { if (ok) { log('skin_pixous', { skin: k.id, prix: px.prix }); d.onclick(); } });
        else openPaywall('bestiole-' + k.id);
      };
      $('skins').appendChild(d);
    }
  }

  // Offre « à vie » en mode mesure : rien n'est vendu.
  let payFrom = '';
  function openPaywall(from) {
    if (PREMIUM()) { XlndrCompte.ouvrir(); return; } // déjà premium : pas de fausse porte
    payFrom = from;
    $('price').textContent = s.price;
    log('paywall', { depuis: from, action: 'ouvert', prix: s.price });
    open('m-pay', '#payT');
  }
  $('buy').onclick = () => openPaywall('suivi');
  $('payGo').onclick = () => { log('paywall', { depuis: payFrom, action: 'achat_clic', prix: s.price }); close('m-pay'); open('m-soon'); };
  $('payNo').onclick = () => { log('paywall', { depuis: payFrom, action: 'ferme', prix: s.price }); close('m-pay'); };

  // Modales
  let opener = null;
  const focusables = m => [...m.querySelectorAll('button,input,textarea,select,a[href]')].filter(e => !e.disabled && e.offsetParent !== null);
  function open(id, focusSel) {
    if (!document.querySelector('.modal:not([hidden])')) opener = document.activeElement;
    $(id).hidden = false;
    const f = (focusSel && $(id).querySelector(focusSel)) || focusables($(id))[0];
    if (f) f.focus();
  }
  function close(id) {
    $(id).hidden = true;
    if (!document.querySelector('.modal:not([hidden])') && opener && opener.focus) { opener.focus(); opener = null; }
  }
  function closeTop(how) {
    const m = [...document.querySelectorAll('.modal:not([hidden])')].pop(); if (!m) return;
    if (m.id === 'm-pay') log('paywall', { depuis: payFrom, action: 'ferme', prix: s.price });
    if (m.id === 'm-rate') { s.rated = GP.dayKey(); save(); }
    close(m.id);
  }
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closeTop());
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeTop(); }));
  document.addEventListener('keydown', e => {
    const m = [...document.querySelectorAll('.modal:not([hidden])')].pop(); if (!m || e.key !== 'Tab') return;
    const f = focusables(m); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (!f.includes(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }

  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    closeTop();
  });

  // Note fun : proposée au plus une fois par jour, jamais bloquante.
  function maybeRate() {
    if (s.rated === GP.dayKey() || s.labo === false) return;
    setTimeout(() => openRate(), 1400);
  }
  function openRate() {
    $('stars').innerHTML = '';
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement('button');
      b.textContent = '💧'; b.setAttribute('aria-label', i + ' sur 5'); b.style.opacity = .35 + i * .13;
      b.onclick = () => { log('note_fun', { valeur: i }); mesure('fun.' + i); s.rated = GP.dayKey(); save(); close('m-rate'); toast(s.labo === false ? 'Labo coupé : rien n’est enregistré' : 'Merci pour ta note !'); };
      $('stars').appendChild(b);
    }
    open('m-rate');
  }
  $('rate').onclick = openRate;

  // Porte mystère
  document.querySelectorAll('[data-door]').forEach(b => b.onclick = () => {
    if (s.door === b.dataset.door) { toast('Ton vote est déjà noté.'); return; }
    s.door = b.dataset.door;
    // un seul vote par appareil : changer d'avis remplace le vote précédent
    s.log = s.log.filter(e => e.type !== 'porte_mystere');
    log('porte_mystere', { idee: 'widget-ecran-accueil', vote: s.door });
    save(); syncSettings(); toast('Vote noté, merci !');
  });

  // Envoyer mes données (partage natif, sinon copie)
  $('send').onclick = async () => {
    const ex = GP.feedbackExport(s, PLATEFORME);
    const txt = GP.feedbackSummary(ex) + '\n\n' + JSON.stringify(ex);
    try {
      if (navigator.share) { await navigator.share({ title: 'Gourde pixel · Labo', text: txt }); log('envoi', {}); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    $('sendTxt').value = txt; open('m-send');
  };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('sendTxt').value); toast('Copié !'); log('envoi', {}); }
    catch (e) { $('sendTxt').select(); toast('Sélectionné : copie-le à la main'); }
  };

  $('reset').onclick = () => {
    if (!confirmReset()) return;
    const price = s.price, labo = s.labo; s = GP.freshState(); s.price = price; s.labo = labo; save(); lastMood = ''; render(); renderStats(); syncSettings();
    toast('Tout est remis à zéro.');
  };
  // double appui au lieu d'une boîte confirm() bloquante
  let armed = 0;
  function confirmReset() {
    if (Date.now() - armed < 4000) { armed = 0; return true; }
    armed = Date.now(); toast('Appuie encore une fois pour tout effacer'); return false;
  }

  // Réglages
  function syncSettings() {
    $('goal').value = s.goal; $('goalVal').textContent = s.goal; $('remind').value = String(s.reminder);
    $('labo').checked = s.labo !== false;
    for (const id of ['door', 'rate', 'send']) $(id).hidden = s.labo === false;
    document.querySelectorAll('[data-door]').forEach(b => b.setAttribute('aria-pressed', String(s.door === b.dataset.door)));
  }
  document.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => {
    GP.setGoal(s, s.goal + Number(b.dataset.goal)); save(); syncSettings(); render(); log('reglage', { objectif_ml: s.goal });
  });
  $('goal').oninput = () => { $('goalVal').textContent = GP.clampGoal($('goal').value); };
  $('goal').onchange = () => { GP.setGoal(s, $('goal').value); save(); render(); log('reglage', { objectif_ml: s.goal }); };
  $('remind').onchange = async () => {
    s.reminder = Number($('remind').value); save();
    if (s.reminder && 'Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch (e) { /* ignoré */ }
    }
    log('reglage', { rappels_min: s.reminder });
    planReminder(); render();
  };

  $('labo').onchange = () => {
    s.labo = $('labo').checked;
    if (window.XlndrLabo) XlndrLabo.choisir(s.labo);
    if (!s.labo) s.log = [];
    save(); syncSettings(); toast(s.labo ? 'Labo activé, merci !' : 'Labo coupé et vidé.');
  };

  // Rappels : minuterie locale tant que la page vit (pas de serveur, pas de push).
  let rt = 0;
  function planReminder() {
    clearTimeout(rt);
    if (!s.reminder || GP.level(s) >= 1) return;
    rt = setTimeout(remind, s.reminder * 60000);
  }
  async function remind() {
    const h = new Date().getHours();
    if (h >= 8 && h < 22 && GP.level(s) < 1) {
      const body = 'Gloup a soif : ' + GP.todayMl(s) + ' / ' + s.goal + ' ml aujourd’hui.';
      try {
        if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification('Un petit verre ?', { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'gp-rappel' });
        } else toast(body);
      } catch (e) { toast(body); }
    }
    planReminder();
  }

  if (IS_ANDROID_APP) $('kofi').hidden = true; // règle paiements Google Play
  $('ver').textContent = 'v' + GP.VERSION;
  // Compte xlndr lab (facultatif)
  function updCompte() {
    const e = window.XlndrCompte ? XlndrCompte.etat() : null;
    $('compteTxt').textContent = !e ? 'Compte indisponible.' : !e.connecte ? 'Facultatif : garde ton premium, tes thèmes et tes médailles dans toutes les apps xlndr lab.' : (e.premium ? '★ Premium · ' : 'Connecté·e · ') + e.email;
    $('compte').textContent = e && e.connecte ? 'MON COMPTE' : 'ME CONNECTER';
    $('buy').hidden = PREMIUM();
    if (!$('s-stats').hidden || !$('s-set').hidden) renderStats();
  }
  // Compte, pixous, thèmes, consentement, installation, son, hors ligne : le socle (xlndr-socle.js) branche tout et ouvre les fenêtres des boutons data-xs.
  // Quand le compte ou les droits changent (connexion, déconnexion, déblocage, avantage offert ou retiré), il envoie « xs-droits » : on redessine.
  addEventListener('xs-droits', () => { updCompte(); saison(); render(); });
  updCompte();
  saison(); syncSettings(); render(); planReminder();
  // Comptage de niveau 1 déjà déclaré dans kit/collecte.json : ouvertures, et installations (une fois par appareil, même clé qu'avant : personne n'est recompté).
  mesure('ouvertures');
  try {
    const nomInst = 'xlndr-n1-gourde-pixel-inst';
    if (!localStorage.getItem(nomInst) && (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)) { mesure('installations'); localStorage.setItem(nomInst, '1'); }
  } catch (e) { /* stockage bloqué */ }

  // Raccourcis d'icône (appui long sur l'icône, Android) : un geste, rien ne quitte le téléphone.
  const sc = GP.shortcutAction(location.search, s);
  if (sc) {
    history.replaceState(null, '', location.pathname); // un rechargement ne rajoute pas de verre
    log('raccourci', { action: sc.type });
    if (sc.type === 'verre') { toast('+1 verre de ' + sc.ml + ' ml, depuis le raccourci'); addDrink(sc.ml); } // le message d'objectif atteint passe par-dessus
    else if (sc.type === 'journee') { const b = document.querySelector('nav [data-tab=stats]'); if (b) b.click(); }
  }
  if (!s.log.some(e => e.type === 'ouverture' && e.t === GP.dayKey())) log('ouverture', {});

})();
