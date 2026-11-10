# A3 — Playwright déclaré dans le projet

10 novembre 2026 · Codex · branche `codex/020-a3`, empilée sur A2. **Non relu.**

`playwright-core` devient une dépendance de développement exacte. Les 35 recettes qui chargeaient le module par un chemin personnel utilisent désormais la résolution locale du paquet. La documentation décrit `npm install`, Chrome installé et les ensembles fonctionnels/cadence séparés.

La version `1.63.0-alpha-2026-08-05` est celle du pilote déjà utilisé pendant A1 et A2. Elle existe dans le registre npm ; les 38 fichiers JavaScript/JSON de son archive publique ont été comparés par SHA-256 au paquet personnel : aucune différence (`artifacts/020/a3/registry/comparison.json`, `tmp_b9071630`, `tmp_f0d58cee`). Cette déclaration n’introduit donc pas une mise à jour du pilote au milieu de la qualification.

Les modifications des deux manifestes (`package.json`, `package-lock.json`) sont nécessaires au lot A3 prévu au plan. Aucun rendu, règle de jeu, sauvegarde ou interface de produit n’est modifié.

## Installation neuve

Preuve complète verte avec Portly (`tmp_35d32f73`, 48 s) : clone Git distinct sous `artifacts/020/a3/fresh-clone`, sans lien `node_modules`, avec le diff candidat appliqué avant son commit.

- `npm install` : vert (`tmp_d8dd4f7c`).
- Résolution : `playwright-core/index.js` vient du `node_modules` de ce clone, version exacte confirmée (`tmp_394ae99e`). L’assertion vérifie le chemin réel, pour exclure un repli sur les dépendances du worktree parent.
- Serveur temporaire Portly propre sur **5275**, puis `review-game` exécuté depuis le clone : vert (`tmp_d76406fc`).
- Serveur temporaire arrêté avec Portly ; le serveur de travail sur 5274 reste disponible.

Le détail est dans `artifacts/020/a3/fresh-proof.json`, les journaux `codex-020-a3-*.log` et les captures de `fresh-game`.

## Vérifications

TypeScript racine et packages, `npm test` **103/103**, tests des gardes et diagnostics **8/8** : verts (`tmp_a782f1f6`). Aucun chemin personnel Playwright ne reste dans `scripts/review-*.mjs`. Le verrouillage ajoute uniquement ce paquet ; aucune autre dépendance n’est mise à jour. Les deux anciens outils de profilage `profile-waves.mjs` et `qualify-waves.mjs`, hors des recettes et de la zone de ce lot, restent inchangés.

Captures du clone regardées : lancement sur ordinateur, poches ouvertes et jeu au téléphone. Le masquage du joueur par la canopée dans la vue ordinateur reste le défaut déjà décrit au plan 020, traité par B1 ; aucun rendu n’est modifié dans A3.

Suite village finale : **22/22 vertes au premier essai**, GPU initiaux de 0 à 100 % (`tmp_71cafee6`, 982 s, `artifacts/020/a3/village-final`). Captures supplémentaires regardées : onglet rechargé avec les derniers réglages et banc rétabli dans un contexte de visite neuf.
