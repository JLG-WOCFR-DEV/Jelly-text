# F2 — Découvrir la nuit

Livré : aide complète « Décor et heure », mention dans les trois lignes compactes conservées, indice unique après 40 s de jour dans la Mini-ville. Son bouton ouvre Décor pour choisir Nuit. Panneaux, transactions et relecture gardent l’indice silencieux. Les annonces ne parlent de la statue que dans la ville.

Quatrième défi de ville : « Admirer la statue la nuit ». La mascotte incarnée reste trois secondes physiques sur la place, entre 21 h et 5 h, en direct. Sortir, quitter la nuit ou changer de session interrompt ce délai. Les dix défis du salon restent distincts.

## Vérification

```sh
node scripts/review-night-discovery.mjs http://127.0.0.1:5284/ docs/verification/finitions-F2-2026-10-18/accepted
node scripts/review-town-challenges.mjs http://127.0.0.1:5284/ docs/verification/finitions-F2-2026-10-18/defis-jour
npm run check
```

Portly, Chrome installé visible, WebGPU. `accepted/` conserve aide, indice, action vers Nuit, toast et compteur **1 / 4**. L’attente n’est pas accélérée (40 s depuis l’entrée du coach dans le décor, dont environ 4 s de préparation et d’aide). Le parcours historique des trois défis de jour reste vert, avec **3 / 4** et **0 / 10** au salon. p95 indicatif du toast : **18,5 ms**, médiane 16,7 ms.

CPU : `verify-coach` **55 assertions**, `verify-challenges` **2 196 assertions** ; positifs aux bornes 21 h / 5 h et à minuit, négatifs de jour, en relecture, hors place et en l’air, interruption de la durée. `npm run check` vert (`tmp_5b30901c`, 101 s, `check.log`). Les attentes 13 → 14 défis et 3/3 → 3/4 changent parce qu’un quatrième défi existe ; aucune assertion supprimée.

La première capture réussissait aussi le bain, car son départ frôlait la fontaine ; la tentative finale part de la zone sèche. Aucune réussite n’est injectée dans les recettes.

## Limites

Cadence de ce Mac, sans téléphone réel. Pas de mesure de téléchargement dans ce lot. Aucun fichier protégé modifié.
