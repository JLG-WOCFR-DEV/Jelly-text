# Retour Grok — personnage du 25 septembre 2026

Le rapport et les preuves sont dans [docs/verification/grok-personnage-2026-09-25.md](../verification/grok-personnage-2026-09-25.md). Les captures sont dans `artifacts/grok-personnage-2026-09-25/`.

HEAD inchangé : `573d35825faa7437326d601eda87198c43485ce6` sur `codex/grok-g10-a11y`. Le manifeste de reprise n’avait aucun écart. Aucun commit.

H0, H1, H2 et la revue H4 sont livrés. H3 fournit endurance et export, avec des limites de preuve sur les gestes signalées par la revue Astra du 26 septembre. H5 attend un téléphone. L’onglet réellement masqué n’a pas été obtenu : `document.hidden` est resté faux.

H3 dans l’app : vingt cycles mascotte / huit / Promenade, cinquante tentatives d’interaction (dont treize ratés), pause, cinq minutes stables (16,7 ms, 77 933 740 octets), ZIP de 22 PNG 1080 × 808. Le retour au début refuse un clip qui a modifié la composition et accepte un clip de rebonds. Preuves : `h3-session.json`, `h3-animation.zip`.

Budget dans l’app : l’import des cinq mascottes taille 2 affiche « Budget de surface dépassé (456/384 briques). », garde la mascotte témoin, ne plante pas. Recharger cette scène efface le message et laisse la simulation en pause. Captures `h2-budget-after.png` et `h2-budget-recovered.png`.

Ticket 2 rejoué sans toucher au moteur. Sur les trois contacts, un pont est présent. Sans pont, l’inspecteur retrouve exactement les 3,27 / 3,96 / 7,42 mm de `h2-mixed.json`. Avec `host.tethers()`, les maxima passent à 0,066 / 0,088 / 0,066 mm et `valid` devient vrai. Preuve nouvelle : `h2-contacts-tether-diagnostic.json`. Le cache visage reste en place.

`src/graphics/mascot.ts` et `scripts/verify-mascot.ts` n’ont pas été repris. `npm run check` de la session précédente : job Portly `tmp_112b77bf`, sortie 0.
