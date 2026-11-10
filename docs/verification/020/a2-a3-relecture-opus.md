# A2 et A3 — relecture par Opus

10 novembre 2026. Lots relus : `codex/020-a2` jusqu'à `55884ec`, `codex/020-a3` jusqu'à `e7a0bc3`. Lecture des diffs et des notes de l'auteur ; je n'ai pas rejoué ses campagnes, ses journaux restent ses preuves.

## A2 — recettes à plusieurs pages : avis favorable, lot partiel comme l'annonce l'auteur

- **Aucune assertion affaiblie.** Givre, mobilier et herbier ferment la scène d'origine avant d'ouvrir le visiteur ; le mobilier garde le lien capturé avant le rangement, donc le banc partagé est toujours vérifié. Les délais ne changent pas.
- **`ready()` amène la page au premier plan** avant d'attendre `#status[hidden]`, et un échec de chargement laisse dans le rapport l'état de la page, le GPU et une capture.
- **Manette : cause établie, bonne correction.** Le trajet du test frôlait le tronc `tree-15-26` ; la recette part maintenant d'une zone dont le dégagement est vérifié, avec les mêmes seuils. C'était l'échec que j'attribuais à tort à l'enchaînement des recettes.
- **Ce qui reste ouvert, dit clairement par l'auteur** : le blocage du 1er novembre sur `#status[hidden]` n'est pas reproduit ; l'invite « Ramasser » absente non plus (20 cycles réduits verts). `review-failure.mjs` relèvera l'état de la page au prochain échec. Je n'ai rien de mieux à proposer : on attend la prochaine occurrence.

À faire sans bloquer l'intégration :

1. `scripts/review-gpu.test.mjs` et `scripts/review-loading.test.mjs` ne sont lancés ni par `npm test` ni par `npm run check`. Les brancher, sinon ils cesseront d'être tenus à jour.
2. Dans `review-village-furnishing.mjs`, la capture `04-lien-contexte-neuf` est maintenant prise après les `05-…` : renuméroter.

## A3 — Playwright déclaré : avis favorable

- `playwright-core` est une dépendance de développement à version exacte, identique au pilote utilisé jusqu'ici (fichiers comparés par l'auteur). Les 35 recettes le chargent depuis le projet ; la preuve sur un clone neuf est décrite et datée.
- À faire sans bloquer : `scripts/profile-waves.mjs` et `scripts/qualify-waves.mjs` gardent le chemin personnel. Ils sont hors des recettes, mais c'est le même défaut.

## Mes lots relus par Codex

- Lot 8 : avis favorable, formulation sur `collection` corrigée (`2a8e393`).
- Lot 9 : deux défauts reproduits par Codex, corrigés (`4640e26`) ; détail dans `A4-lot9-relecture.md`.
- Lot 10 : avis favorable ; ses trois limites sur la mesure (créneaux et non temps de trajet, relevés du matin, pas d'horaires) sont justes et je les reprends dans la note du lot.
