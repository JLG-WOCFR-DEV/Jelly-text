# F0 — Recettes sans écrasement

Livré sur `codex/016-finitions`, serveur Portly `jelly-codex-016`, port 5284. Aucun push.

`scripts/run-recettes.mjs <base> --set salon|ville|tout` exécute neuf recettes séquentielles. Chaque tentative conserve ses captures et son journal ; `results.json` conserve code, durée, dernière erreur et historique des tentatives. `--retry-failed` rejoue une seule fois chaque échec, sans effacer sa preuve. `--out <dossier>` permet une publication explicite.

Les sorties omises des recettes historiques, des contrôles d’export et des aperçus de ville ne visent plus `docs/`. Les anciennes CLI à argument de phase gardent cet argument et acceptent le dossier en argument suivant.

## Vérification

Commandes via Portly depuis ce worktree :

```sh
node scripts/run-recettes.mjs http://127.0.0.1:5284/ --set tout --retry-failed
npm run check
```

Neuf recettes vertes dès la première tentative, Chrome installé visible (`headless: false`), WebGPU. Début 21:56:12 UTC, fin 22:01:26 UTC. Sortie automatique : `/tmp/jelly-recettes/2026-10-18T21-56-12-756Z-58795/`. `git status --porcelain docs/` est resté vide après le lancement et à la fin, avant la copie explicite des preuves dans ce dossier (`recettes/`). Syntaxe de tous les scripts de recette vérifiée. `npm run check` vert, job `tmp_02f340d5`, 132 s, journal `check.log`.

Les parcours salon imposent `?decor=salon` ; les parcours ville utilisent `town-review-kit.mjs`, en unités de plan. Les captures et mesures initiales sont dans `recettes/ville/attempt-1/review.json`. Aucun test affaibli, aucun fichier protégé modifié.

## Limites

Les cadences sont celles de ce Mac ; pas de téléphone physique. Les répertoires temporaires sont éphémères, les preuves de cette livraison sont copiées explicitement ici. Pas de mesure de poids de première visite dans ce lot (F4).
