// Test navigateur local : parcours complet sans erreur console. Usage : node test/smoke.cjs (serveur sur :8080)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  // Serveur du compte joint (offres pixous, compte) : l'atelier n'a pas de réseau, on répond « rien d'ouvert ».
  await p.route('https://compte.xlndrlab.online/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"offres":[]}' }));
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8080/'); await p.waitForTimeout(800);
  await p.click('#xc-r'); // fenêtre « Tes données, ton choix » du socle : refuser
  for (const b of ['[data-xs=themes]', '[data-xs=choix]']) if (!(await p.locator(b).count())) throw new Error('bouton du socle absent : ' + b);
  await p.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/1-vide.png' : '/tmp/gp-1.png' });
  for (const t of ['500 ml', '500 ml', '250 ml']) await p.click(`#glasses >> text=${t}`);
  const ml = await p.textContent('#ml'); if (ml !== '1250') throw new Error('ml=' + ml);
  await p.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/2-plein.png' });
  await p.click('#glasses >> text=330 ml'); await p.waitForTimeout(1700);
  if (await p.isHidden('#m-rate')) throw new Error('note fun non proposée');
  await p.click('#stars button:nth-child(5)');
  await p.click('#undo'); if (await p.textContent('#ml') !== '1250') throw new Error('annuler');
  await p.click('nav >> text=SUIVI'); await p.waitForTimeout(200);
  await p.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/3-suivi.png' });
  await p.click('.skin:nth-child(2)'); await p.click('#payGo'); await p.click('#m-soon [data-close]');
  await p.click('nav >> text=RÉGLAGES'); await p.click('[data-door=oui]');
  await p.screenshot({ path: (process.env.SHOT_DIR || '/tmp') + '/4-reglages.png', fullPage: true });
  await p.reload(); await p.waitForTimeout(500);
  if (await p.textContent('#ml') !== '1250') throw new Error('sauvegarde locale');
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('gp_v1')));
  const types = st.log.map(e => e.type);
  for (const t of ['paywall', 'note_fun', 'porte_mystere', 'objectif']) if (!types.includes(t)) throw new Error('journal sans ' + t);
  if (JSON.stringify(st).match(/T\d\d:\d\d/)) throw new Error('heure dans les données');
  // hors ligne (le socle n'enregistre le service worker qu'en https : ici on l'enregistre à la main, puis on recharge pour qu'il prenne la main)
  await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await p.reload(); await p.waitForTimeout(600);
  await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(400);
  if (await p.textContent('#ml') !== '1250') throw new Error('hors ligne');
  // raccourci d'icône « +1 verre » (hors ligne aussi) : même taille que le dernier verre, adresse nettoyée
  await p.goto('http://localhost:8080/?action=verre'); await p.waitForTimeout(400);
  if (await p.textContent('#ml') !== '1500') throw new Error('raccourci +1 verre');
  if (new URL(p.url()).search) throw new Error('adresse du raccourci non nettoyée');
  await p.reload(); await p.waitForTimeout(300);
  if (await p.textContent('#ml') !== '1500') throw new Error('raccourci compté deux fois');
  await b.close();
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('Parcours OK (boire, note, annuler, suivi, offre, porte mystère, sauvegarde, hors ligne, raccourci)');
})().catch(e => { console.error(e); process.exit(1); });
