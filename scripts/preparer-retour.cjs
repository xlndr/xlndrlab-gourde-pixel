// Retour en arrière (avant le socle) : à lancer sur un dossier www qui contient l'ancien code (0.1.12), après
//   git checkout v0.1.12 -- www
// Il met le service worker de l'ancienne version à un numéro PLUS GRAND que la version en ligne (ici 0.1.14) et lui apprend à effacer
// les caches de la version sur le socle (xs:gourde-pixel:…). Sans cela, l'ancien service worker, qui cherche dans tous les caches,
// continuerait de servir la page de la version sur le socle à ceux qui l'ont déjà reçue : le retour en arrière ne se verrait pas.
// Usage : node scripts/preparer-retour.cjs www [numéro]      (numéro par défaut : 0.1.14)
'use strict';
const fs = require('node:fs'), path = require('node:path');
function preparer(dossier, numero = '0.1.14') {
  if (!/^\d+\.\d+\.\d+$/.test(numero)) throw new Error('numéro x.y.z attendu');
  const sw = path.join(dossier, 'sw.js'); let t = fs.readFileSync(sw, 'utf8');
  if (!/const VERSION='gp-[0-9.]+'/.test(t) || !t.includes("n.startsWith('gp-')&&n!==VERSION")) throw new Error('sw.js : ce n’est pas le service worker de l’ancienne version');
  t = t.replace(/const VERSION='gp-[0-9.]+'/, `const VERSION='gp-${numero}'`).replace("n.startsWith('gp-')&&n!==VERSION", "(n.startsWith('gp-')&&n!==VERSION)||n.startsWith('xs:gourde-pixel:')");
  fs.writeFileSync(sw, t);
  return numero;
}
if (require.main === module) { const d = process.argv[2]; if (!d) { console.error('Usage : node scripts/preparer-retour.cjs www [numéro]'); process.exit(2); } console.log('Retour en arrière préparé : service worker en gp-' + preparer(d, process.argv[3])); }
module.exports = { preparer };
