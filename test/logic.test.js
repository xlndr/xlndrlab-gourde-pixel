const test = require('node:test');
const assert = require('node:assert/strict');
const GP = require('../www/logic.js');

const D = (y, m, d, h = 12) => new Date(y, m - 1, d, h);
const fixed = () => 0.5;

test('dayKey : date locale sans heure', () => {
  assert.equal(GP.dayKey(D(2027, 1, 5)), '2027-01-05');
  assert.equal(GP.addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(GP.addDays('2028-02-28', 1), '2028-02-29');
});

test('objectif borné et arrondi à 50 ml', () => {
  assert.equal(GP.clampGoal(10), GP.GOAL_MIN);
  assert.equal(GP.clampGoal(99999), GP.GOAL_MAX);
  assert.equal(GP.clampGoal(1730), 1750);
  assert.equal(GP.clampGoal('abc'), GP.GOAL_DEFAULT);
});

test('boire, annuler, niveau et humeur', () => {
  const s = GP.freshState(fixed); const now = D(2027, 1, 5);
  s.todayKey = GP.dayKey(now);
  GP.setGoal(s, 2000);
  assert.equal(GP.mood(GP.level(s)), 'assoiffee');
  GP.drink(s, 500, now); GP.drink(s, 250, now);
  assert.equal(GP.todayMl(s), 750);
  assert.equal(GP.mood(GP.level(s)), 'tranquille');
  GP.drink(s, -3, now); GP.drink(s, 9999, now); GP.drink(s, 'x', now);
  assert.equal(GP.todayMl(s), 750, 'valeurs absurdes ignorées');
  GP.undo(s, now);
  assert.equal(GP.todayMl(s), 500);
  GP.drink(s, 2000, now);
  assert.equal(GP.level(s), 1, 'plafonné à 1');
  assert.equal(GP.mood(1), 'radieuse');
  assert.deepEqual(s.days['2027-01-05'], { ml: 2500, goal: 2000 });
  GP.undo(s, now); GP.undo(s, now); GP.undo(s, now);
  assert.equal(s.days['2027-01-05'], undefined, 'jour vide retiré');
});

test('changement de jour : on repart de zéro, l\'historique reste', () => {
  const s = GP.freshState(fixed);
  s.todayKey = '2027-01-05';
  GP.drink(s, 300, D(2027, 1, 5, 23));
  GP.drink(s, 200, D(2027, 1, 6, 0));
  assert.equal(GP.todayMl(s), 200);
  assert.equal(s.days['2027-01-05'].ml, 300);
  assert.equal(s.days['2027-01-06'].ml, 200);
});

test('série de jours à l\'objectif', () => {
  const s = GP.freshState(fixed);
  s.days = {
    '2027-01-01': { ml: 1500, goal: 1500 },
    '2027-01-02': { ml: 1600, goal: 1500 },
    '2027-01-03': { ml: 1000, goal: 1500 },
    '2027-01-04': { ml: 2000, goal: 1500 },
    '2027-01-05': { ml: 1500, goal: 1500 }
  };
  assert.equal(GP.streak(s, D(2027, 1, 5)), 2);
  assert.equal(GP.streak(s, D(2027, 1, 6)), 2, "aujourd'hui pas encore atteint : la série tient");
  assert.equal(GP.streak(s, D(2027, 1, 8)), 0);
  const w = GP.week(s, D(2027, 1, 5));
  assert.equal(w.length, 7);
  assert.equal(w[6].k, '2027-01-05');
  assert.equal(w[0].ml, 0);
});

test('loadState répare un état abîmé', () => {
  assert.equal(GP.loadState('pas du json', fixed).goal, GP.GOAL_DEFAULT);
  const s = GP.loadState(JSON.stringify({ goal: 3, skin: 'pirate', reminder: 7, price: '0 €',
    days: { 'bad': { ml: 3 }, '2027-01-01': { ml: 500, goal: 1000 } }, today: [200, -1, 'a'], log: [{ type: 'x' }, null] }), fixed);
  assert.equal(s.goal, GP.GOAL_MIN);
  assert.equal(s.skin, 'goutte');
  assert.equal(s.reminder, 0);
  assert.ok(GP.PRICES.includes(s.price));
  assert.deepEqual(Object.keys(s.days), ['2027-01-01']);
  assert.deepEqual(s.today, [200]);
  assert.equal(s.log.length, 1);
});

test('prix testé : tiré dans la grille 1,99 – 3,99 €', () => {
  assert.equal(GP.freshState(() => 0).price, '1,99 €');
  assert.equal(GP.freshState(() => 0.99).price, '3,99 €');
});

test('journal plafonné, export xlndr-feedback/v1 sans identifiant durable', () => {
  const s = GP.freshState(fixed); const now = D(2027, 1, 5);
  for (let i = 0; i < GP.LOG_MAX + 50; i++) GP.logEvent(s, 'paywall', { depuis: 'suivi', action: 'ouvert' }, now);
  assert.equal(s.log.length, GP.LOG_MAX);
  GP.logEvent(s, 'note_fun', { valeur: 4 }, now);
  const ex = GP.feedbackExport(s, 'web', now, fixed);
  assert.equal(ex.schema, 'xlndr-feedback/v1');
  assert.equal(ex.app, 'gourde-pixel');
  assert.equal(ex.envoye_le, '2027-01-05');
  assert.match(ex.lot, /^[0-9a-f]{6}$/);
  const txt = JSON.stringify(ex);
  assert.doesNotMatch(txt, /T\d{2}:\d{2}/, 'aucune heure');
  for (const e of ex.evenements) assert.match(e.t, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(GP.feedbackSummary(ex), /1 note/);
});

test('sprite : grille 32×32, eau seulement si le niveau monte', () => {
  for (const md of ['assoiffee', 'tranquille', 'contente', 'radieuse']) {
    const px = GP.sprite(0.5, md, 0);
    assert.ok(px.every(p => p.x >= 0 && p.x < 32 && p.y >= 0 && p.y < 32));
  }
  assert.equal(GP.sprite(0, 'tranquille', 0).filter(p => p.c === 'eau').length, 0);
  const a = GP.sprite(0.3, 'tranquille', 0).filter(p => p.c === 'eau').length;
  const b = GP.sprite(0.9, 'tranquille', 0).filter(p => p.c === 'eau').length;
  assert.ok(b > a);
});

test('horloge qui recule : le total du jour déjà rempli est gardé', () => {
  const s = GP.freshState(fixed); s.todayKey = '2027-01-13';
  GP.drink(s, 1000, D(2027, 1, 13));
  GP.drink(s, 200, D(2027, 1, 14));
  GP.drink(s, 300, D(2027, 1, 13));
  assert.equal(s.days['2027-01-13'].ml, 1300);
  assert.equal(s.days['2027-01-14'].ml, 200);
  GP.undo(s, D(2027, 1, 13)); GP.undo(s, D(2027, 1, 13));
  assert.equal(s.days['2027-01-13'].ml, 1000, 'annuler ne descend pas sous la base');
});

test('Labo coupé : rien n\'est journalisé', () => {
  const s = GP.freshState(fixed); s.labo = false;
  GP.logEvent(s, 'paywall', {}, D(2027, 1, 5));
  assert.equal(s.log.length, 0);
  assert.equal(GP.loadState(JSON.stringify({ labo: false }), fixed).labo, false);
});

test('raccourcis d’icône : action lue dans l’adresse', () => {
  const s = GP.freshState(fixed);
  assert.deepEqual(GP.shortcutAction('?action=verre', s), { type: 'verre', ml: 250 });
  s.today = [500];
  assert.deepEqual(GP.shortcutAction('?action=verre', s), { type: 'verre', ml: 500 });
  s.today = [777];
  assert.equal(GP.shortcutAction('?action=verre', s).ml, 250);
  assert.deepEqual(GP.shortcutAction('?action=journee', s), { type: 'journee' });
  assert.equal(GP.shortcutAction('', s), null);
  assert.equal(GP.shortcutAction('?action=pirate', s), null);
});
