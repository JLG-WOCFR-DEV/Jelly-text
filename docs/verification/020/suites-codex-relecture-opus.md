# Suites de Codex — relecture par Opus

11 novembre 2026. Lots relus : `codex/020-suites-vague1` (`9b709a4`) et la garde des erreurs de rendu de `codex/020-relecture-a5` (`b77880e`). Lecture des diffs ; je n'ai pas rejoué ses campagnes.

## Petites suites de la vague 1 : avis favorable

- `scripts/review-gpu.test.mjs` et `scripts/review-loading.test.mjs` sont dans `scripts/tests.json` : `npm test` les lance.
- `review-village-furnishing.mjs` : les captures se suivent dans l'ordre où elles sont prises (`04-saut-sur-le-banc`, puis `05-…`, puis `06-lien-contexte-neuf`).
- `profile-waves.mjs` et `qualify-waves.mjs` chargent Playwright depuis le projet. Plus aucun chemin personnel dans `scripts/`.

## Garde des erreurs de rendu : avis favorable

- `review()` écoute l'événement `context` du navigateur avant toute création de page, donc aussi les contextes ouverts par `browser.newPage`, les visites partagées et les popups.
- Une erreur de console qui parle de WebGPU, de shader ou de validation rend la recette rouge et reste dans `report.renderErrors` avec son origine. Le filtre est celui de `water-materials`, dont l'écoute locale est retirée : pas de double compte.
- Trois tests, branchés sur `npm test`, dont la conservation de l'erreur fonctionnelle d'origine.
- C'est exactement la garde qui aurait arrêté ma régression de rendu du 9 novembre dès la première recette du village.

Rien à corriger.
