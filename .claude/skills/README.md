# Skills partagés de l'équipe xlndr

Choisis par le pilote le 14/12/2026 (tâches T-064 et T-065, QCM dans le Drive : 05_Agents/2026-12-14_qcm-skills-equipe.md).
Copies figées à un commit : pas de mise à jour automatique. Toute mise à jour = une PR qui relit le nouveau texte.

| Skill | Source (commit figé) | Licence | Rôles | Modifié ? |
|---|---|---|---|---|
| handoff | mattpocock/skills@dc4eb4d7e5e8c7a6720fb10d7823984ad11b49bf `skills/productivity/handoff` | MIT | les 12 | Oui : section « xlndr adaptation » ajoutée (Drive, français, Journal, pas de secret) |
| receiving-code-review | obra/superpowers@522986dabe61efd8bee711a6ffe30df679cf6195 `skills/receiving-code-review` | MIT | 1, 2, 3, 4, 5 | Non |
| webapp-testing | anthropics/skills@c82f95bc9d46711013adb11f692bcd915f559ce0 `skills/webapp-testing` | Apache 2.0 (LICENSE.txt) | 2, 4 | Non |

Contrôle fait avant l'ajout : aucun envoi de données vers l'extérieur, aucun coût. Scripts : `webapp-testing/scripts/with_server.py` (lance des commandes locales, teste `localhost`) et 3 exemples dans `webapp-testing/examples/` (`localhost` ou `file://` seulement). Note : le SKILL.md de webapp-testing conseille de ne pas relire les scripts ; chez xlndr, toute mise à jour de ces scripts est relue en PR.
