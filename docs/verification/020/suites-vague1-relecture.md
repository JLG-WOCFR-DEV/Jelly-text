# Suites de la vague 1 — relecture

Codex · branche `codex/020-suites-vague1`, créée depuis `claude/019-collecte` au commit **ad0997b**. **Non relu.** Les trois suites sont celles demandées après la relecture d’A2/A3 par Opus.

## Changements

- `review-gpu.test.mjs` et `review-loading.test.mjs` rejoignent le groupe `core` de `scripts/tests.json`. `npm test` les exécute désormais, ainsi que `npm run check` qui lance le groupe `all`. Le lanceur existant garde un processus Node séparé par fichier.
- Les captures du mobilier suivent l’ordre réel **01 à 06** : `04-saut-sur-le-banc`, `05-banc-range`, puis `06-lien-contexte-neuf`. Les anciennes captures archivées gardent leurs noms. Aucune interaction, attente ou assertion n’est modifiée.
- `profile-waves.mjs` et `qualify-waves.mjs` chargent `playwright-core` depuis les dépendances du projet. Aucun chemin personnel Playwright ne reste dans `scripts/`.

Le registre de tests et les deux anciens outils de profilage sont hors de la zone habituelle de Codex ; leurs changements sont explicitement demandés par le propriétaire dans le message de suite. Aucun fichier de produit, de simulation, de sauvegarde ni de rendu n’est modifié.

## Vérifications

Types racine et packages, puis `npm test` : **108/108 entrées vertes**, dont les deux fichiers de garde contenant dix tests (`tmp_50aea168`, 32 s pour tous les contrôles). `verify-tools` passe 82 assertions sur le correctif `4640e26`, intégré à cette base.

Un contrôle négatif temporaire force une assertion du fichier GPU à échouer, via un préchargement limité au processus de ce test. Le groupe `all --filter review-gpu.test.mjs` exécute bien ce test, rend son échec et quitte au code 1 ; les sources des tests ne sont pas modifiées. Cela vérifie la remontée d’un rouge par le chemin utilisé dans `npm run check`. Le journal de ce rouge volontaire est `artifacts/020/suites-vague1/expected-guard-failure.log`.

Les deux points d’entrée de profilage sont aussi chargés réellement dans des processus Node distincts. Leur appel à `chromium.launch` est remplacé temporairement par un arrêt identifiable avant création du navigateur ; tous deux atteignent le paquet résolu dans le `node_modules` de ce worktree. Il s’agit d’un contrôle d’import, pas d’une mesure de cadence. Détail : `artifacts/020/suites-vague1/entrypoints.json` et `types-tests.log`.

La recette mobilier ciblée passe (GPU à 26 %), puis les **24 recettes du village passent au premier essai**, sans relance et sans erreur de page, sur le serveur Portly de ce worktree, port **5274** (`tmp_0caa8716`, 1 058 s pour l’ensemble). GPU relevé par le lanceur avant chaque recette : **20 à 81 %** ; dans les rapports des recettes : **12 à 62 %**. Rapports : `artifacts/020/suites-vague1/furnishing/review.json`, `village/results.json` et `recettes.log`. Aucune mesure de cadence n’est revendiquée.

Les deux passages du mobilier produisent exactement les captures **01, 02, 03, 04, 05, 06**, dans cet ordre. Captures regardées : saut sur le banc et lien en contexte neuf de la recette ciblée ; lien en contexte neuf, poches à 390 px et objet jeté/repris au clavier de la suite village. Le banc reste présent dans la visite partagée ; la capture finale au clavier est cohérente avec les assertions de dépôt/reprise. Les archives antérieures ne sont pas renumérotées.

## Suite

Les anciens diagnostics A2 restent ouverts jusqu’à une nouvelle occurrence, conformément à la relecture favorable d’Opus. Ce lot ne les déclare pas résolus. Après ces trois suites, Codex attend le feu vert du propriétaire pour la vague 2 ; **C1 n’est pas ouvert**. Aucun push ni aucune fusion n’est effectué.
