# Gourde pixel (xlndr lab)

Une bestiole pixel se remplit à chaque verre d'eau. PWA hors ligne, sans compte, sans serveur, sans pub (tâche T-098).
Hébergement : type A du standard DevOps (GitHub Pages, puis Cloudflare Pages à la v1), adresse publique `gourde-pixel.xlndrlab.online`.

- `www/` : l'app. `logic.js` = logique pure (testée), `app.js` = interface, `sw.js` = cache hors ligne (changer `VERSION` à chaque release).
- Stockage local `gp_v1` uniquement. Le Labo (note fun, Porte mystère, clics sur l'offre) suit le format commun `xlndr-feedback/v1`
  et ne quitte le téléphone que par « Envoyer mes données ».
- Mode **mesure** jusqu'au SIREN : l'offre « Gourde à vie » est une fausse porte. Le prix affiché est tiré une fois par appareil
  parmi 1,99 / 2,99 / 3,99 € pour mesurer la sensibilité au prix. Rien n'est vendu.
- Rappels : minuterie locale tant que l'app est ouverte (PWA). Rappels en tâche de fond = Capacitor Local Notifications (v0.2, Android).

## Licence
Code visible mais **tous droits réservés** (voir `LICENSE`). Les polices restent sous OFL 1.1. À la v1 payante, le dépôt repasse en privé et la publication part sur Cloudflare Pages (standard DevOps), sans changer l'adresse.

## Commandes
- `npm test` : tests unitaires (Node ≥ 22, aucune dépendance).
- `npx http-server www -p 8080 -s -c-1` puis `node test/smoke.cjs` : parcours navigateur complet (Playwright).
- `node scripts/icons.cjs` : régénère les icônes depuis le sprite.

## Process (comme Party Quest)
- Une PR = une chose, CI verte, revue par un autre agent avant fusion.
- **Release / mise en prod = accord du pilote**, une par une : après son OK, l'équipe fusionne la nouvelle version (`VERSION` de `www/sw.js`) dans `main`, et le workflow publie puis crée la release et le tag `vX.Y.Z`. Plan B : publier la release depuis `releases/new?tag=vX.Y.Z&target=main`.
- Avant la 1re mise en prod : dépôt public (vérifier l'historique), Pages activé (source « GitHub Actions »), DNS `gourde-pixel` CNAME → `xlndr.github.io` chez OVH, domaine perso dans Settings > Pages.

## Décisions
- Aucune promesse santé : repère « 1 à 1,5 l d'eau par jour », mention « pas un conseil médical ».
- Lien Ko-fi : PWA seulement, caché dans l'app Android (règle paiements Google Play), comme Party Quest.
