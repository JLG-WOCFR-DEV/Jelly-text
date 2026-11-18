# C6 — relecture Astra de la carte de première prise

Branche relue `codex/020-c6` à `f5d2abf`. La comparaison avec `5f0cef2` porte sur la session village, le panneau, sa feuille de style et les quatre recettes modifiées. Serveur Portly du worktree Astra, port 5275.

## Avis

Réserve P2 sur la conservation de la carte quand le jeu perd le focus. La collection garde la découverte, mais le joueur peut manquer son unique présentation.

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | **Changer d’onglet acquitte une découverte.** Dans le jeu, faire expertiser deux fossiles inconnus. L’ammonite apparaît avec « Prise suivante ». Ouvrir un onglet vide puis revenir, sans appuyer sur le bouton ni sur Échap. Le trilobite est déjà affiché avec « Continuer ». Chrome a émis un `blur` natif. `PlayInput.onWindowBlur` (`src/input.ts`, ligne 416) appelle le même rappel qu’Échap. Celui-ci appelle `village.closePanel()` puis `nextDiscovery()` (`src/ui/village.ts`, ligne 214). Une perte de focus devrait suspendre la commande en cours et laisser la même carte à lire. |
| P3 | **La recette accepte le portrait d’une autre espèce.** Dans `scripts/review-village-activities.mjs`, ligne 21, elle décode le PNG et vérifie sa largeur de 128 px. Tous les portraits du catalogue ont cette largeur. Comparer aussi la source du portrait à celle de l’espèce prise préserverait le critère de C6. |

## Reproduction du P2

La sonde locale `artifacts/020/astra/c6-focus.mjs` prépare deux fossiles à expertiser devant Pistache dans `/apps/game/`. L’essai décisif utilise deux onglets Chrome et désactive l’émulation de focus de Playwright. Le rapport donne `before=nougat-ammonite`, `after=nougatine-trilobite`, un événement de perte de focus avec `isTrusted=true` et une sortie 1. Les captures avant et après montrent les deux titres et les deux boutons. Preuves locales dans `artifacts/020/astra/c6/focus/3/`.

Le premier essai de la sonde s’est arrêté à la création du deuxième onglet. Le deuxième a conservé l’ammonite, mais Chrome n’a émis aucun événement de focus avec l’émulation activée. Seul le troisième exerce le cas signalé.

## Vérifications indépendantes

Les deux vérifications TypeScript et les 114 tests CPU du groupe par défaut passent sur la révision relue. Les rapports de Chrome sont conservés sous `artifacts/020/astra/c6/<recette>/<essai>/review.json`.

| Recette | Résultat sur 5275 |
| --- | --- |
| `village-activities` | Verte, 178 s, GPU initial 93 %. Bar à la myrtille, fourmi de sucre et oursin expertisé. Le retour au comptoir, la sauvegarde sans don et l’absence de carte pour une espèce connue ou des poches pleines sont exercés. |
| `village-museum` | Verte, 54 s, GPU initial 43 %. Deux spécimens identiques donnent une carte. Dans le groupe mixte, le trilobite puis la fougère apparaissent et Échap ramène au comptoir. Les trois dons persistent après rechargement. |
| `village-herbarium` | **Rouge deux fois en exécution isolée.** Essai 1, GPU 74 % au départ et 76 % au constat, échec de la marche vers le salon après la reconstitution de la tasse (ligne 37). Essai 2, GPU 0 % au départ et 76 % au constat, attente de l’invite « Observer » expirée à 90 s (ligne 34). Les deux s’arrêtent avant la pêche et le nouveau clic sur Continuer. L’imputabilité à C6 reste indéterminée. |
| `village-frost` | **Rouge deux fois en exécution isolée.** Essai 1, GPU 75 %, l’invite « Pêcher » expire alors que le panneau « Les promenades du salon » est ouvert. Essai 2, GPU 64 %, la prise est acquittée, puis la marche vers le salon échoue. Le panneau est fermé sur la capture d’échec. La coexistence finale des deux promenades reste à vérifier sur cette branche. |

Les captures du bar, de la fourmi et de l’oursin montrent un portrait distinct, le nom, la phrase et l’action visibles à 1440, 390 et 320 px. J’ai aussi regardé l’accueil, les dons et les galeries du musée, les carnets et les captures d’échec des deux promenades. Aucun des six rapports officiels ne consigne d’erreur JavaScript ou de rendu.

Deux lancements préliminaires de l’herbier se sont chevauchés au terme des tests CPU. Je les ai arrêtés et écartés. Les deux essais rouges cités pour l’herbier proviennent du rejeu séquentiel intégral, job Portly `tmp_f4f3ca6c`.

## Limites

Cadence, manette physique et lecteur d’écran système non mesurés. Le tactile et la manette de la recette sont simulés. La suite complète, le build de distribution et les groupes CPU hors `npm test` n’ont pas été rejoués. Le vert des replays de l’auteur et ses 28/30 au passage complet restent ses résultats historiques.
