# Machine à vagues — 14 octobre 2026

Travail isolé dans `Jelly-text-wt-vagues`, branche `codex/machine-vagues`, depuis `1ac1d25`. Plan de référence : [007](../../plans/007-bassin-machine-a-vagues.md).

## Lot 0 — Référence

- Recette navigateur : `scripts/review-waves.mjs`, aperçu existant `http://127.0.0.1:5278/`. Charge « Au fil de l’eau », capture face et trois-quarts, traîne une gelée, suit le sillage. Desktop et viewport mobile simulé.
- Mesure CPU : `scripts/measure-waves.ts`, 120 images de chauffe puis 780 mesures, trois et huit corps. Mesure séparément `Basin.update` et la poussée. Aucun coût GPU inclus.
- Les résultats et éventuels blocages sont conservés dans [le dossier de preuves](machine-vagues-2026-10-14/).
- Vérifié dans Chrome : captures desktop 1280 × 860 et viewport 390 × 844, face, trois-quarts et sillage. Le menu mobile demande de passer par le sélecteur de section ; recette corrigée après une première tentative interrompue. Aucun appareil mobile réel testé.
- CPU de référence : `Basin.update` médian **1,718 / 1,604 ms** (3 / 8 corps), poussée **0,0054 / 0,0059 ms par pas**. [Données brutes](machine-vagues-2026-10-14/baseline-cpu.json).
- `npm run check` réussi via Portly `tmp_9a13d603` (suite complète, typage, build, distribution). [Journal](machine-vagues-2026-10-14/lot-0-check.log).

## Lot 1 — Champ physique

- Implémenté : grille 96 × 70 (Éco 64 × 46), équation d’onde amortie, bord elliptique de réflexion 0,85, propagation à 0,24 m/s (traversée 2,5 s), interpolation des hauteurs/pentes/vitesses. État et traces de déplacement dans l’instantané du monde. La qualité physique dépend du document, jamais de la cadence du GPU.
- Le corps injecte son changement de volume et son déplacement ; la poussée lit la hauteur locale. Le volume déplacé est mesuré à la ligne d’eau moyenne pour éviter de réinjecter une vague dans elle-même. Cette correction a supprimé un entretien artificiel des oscillations détecté par le test de repos des six formes.
- Supprimé : `WaterRipples` et ses anneaux purement décoratifs. La pause fige le champ ; un déplacement en pause agit lors du prochain pas physique.
- Tests CPU : CFL **0,225 / 0,148** (< 1), impulsion arrivant au mur puis revenant au centre, énergie décroissante sans source, dix minutes finies en haute et Éco, instantanés exacts, 30/60/120 Hz identiques, sillage mesurable, six formes toujours flottantes (593 assertions bassin, 22 assertions champ). La lisibilité visuelle du sillage reste à qualifier avec le rendu du lot 3.
- Suite complète `npm run check` verte : Portly `tmp_a9a69f3f`, [journal](machine-vagues-2026-10-14/lot-1-check.log). Recette Chrome sans erreur JS : `tmp_4d5e9eb8`, [captures intermédiaires](machine-vagues-2026-10-14/field/review.json).

## Lot 2 — Document, commande et source

- Implémenté : `waveMachine` optionnel et validé, absence conservée à l’import, commande `setWaveMachine`, historique « Machine à vagues », enregistrement/relecture. Refus sans bassin et en laboratoire ; retirer le bassin retire son réglage (annulable).
- Pale physique au bord −X : bande forcée, périodes 1,8 / 1,4 / 1,0 s, amplitudes source 2 / 4 / 7 mm. Montée 1,5 s, arrêt 2 s, phase et départ dans l’instantané. Mode effectif plafonné à Douce en mouvement réduit. Limite dissipative à ±14 mm, soit 5 mm sous le rebord ; aucun débordement.
- Événements par corps `waveLift`, `waveHit`, `waterEnter`, intensité et cadence bornée sur l’horloge physique. Réactions branchées au lot 5.
- Tests CPU : annuler/rétablir et deux relectures de 10 s donnent des instantanés **strictement identiques**, donc positions à mieux que 1e−6. Après 40 s, dérive vers +X de **1,33 / 3,48 / 56,78 mm** (Douce / Houle / Tempête), sans passage de paroi ; crêtes observées **2,51 / 5,17 / 6,52 mm**. Les interférences modulent la hauteur hors de la source.
- Ce lot qualifie le comportement CPU, pas encore l’aspect de la machine ni la lecture visuelle des vagues.
- `npm run check` vert, Portly `tmp_3a092f5c` ; 7 437 assertions machine. [Journal](machine-vagues-2026-10-14/lot-2-check.log).
