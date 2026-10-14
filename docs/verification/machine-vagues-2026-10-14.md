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

## Lot 3 — Surface et appareil

- Implémenté : hauteurs et normales du champ sur la grille polaire, conservée pour épouser le bord sans triangles sortants. 5 289 sommets en haute, 1 625 en Éco (contre 10 465 au départ). Réflexion 0,5 / 0,3 ; qualité Auto suit les budgets graphiques sans changer la physique.
- Texture de pentes et courbure en demi-précision pour déformer la mosaïque et concentrer la lumière. Liseré sur les crêtes réelles, réflexion déformée par les normales, transmission 0,98 conservée. Les premières captures trop discrètes ont conduit à concentrer le liseré près du sommet de la vague.
- Caisson ivoire, embase et voyant sauge, bras et pale modelés en code, ombres actives. La pale lit la phase du monde. Aucun obstacle physique ajouté. Tap sans glissement → même commande annulable ; mouvement, annulation de pointeur et perte de capture ne l’activent pas.
- Vérifié dans Chrome : [Houle face et trois-quarts](machine-vagues-2026-10-14/render-final/review.json), desktop et viewport mobile, pale et visages lisibles. Les images `1280-propagation-3.png` et `1280-propagation-4.png` montrent le liseré passer du centre vers +X, puis un nouveau train près de la pale. La lecture du rebond en mouvement reste à confirmer dans la recette d’intégration.
- CPU, même banc que le lot 0 : bassin complet **0,378 / 0,359 ms** médian, champ **0,108 / 0,104 ms par image à 60 Hz**, pour 3 / 8 corps. [Données](machine-vagues-2026-10-14/lot-3-cpu.json). Ce sont des mesures Node, pas des temps GPU.
- `npm run check` vert : Portly `tmp_1dbe5251`, [journal](machine-vagues-2026-10-14/lot-3-check.log). Test pointeur ajouté (tap, glissement, annulation), phase de la pale et réduction réelle des sommets testées sur CPU.
- Recette Chrome [machine à l’arrêt](machine-vagues-2026-10-14/wake-only/review.json) : tap Arrêt → Douce puis Annuler → Arrêt vérifiés sur les deux tailles, aucune erreur JS.

- Recette finale de traînée avec l’outil Malaxer : [captures et télémétrie](machine-vagues-2026-10-14/wake-live/review.json). Le couplage horizontal renforcé produit une crête courbe visible vers la paroi droite après relâchement (`1280-sillage-700.png`), sans anneau décoratif. La lecture complète du retour de vague et le confort visuel sur téléphone réel restent des réserves de recette humaine ; les lots suivants n’en dépendent pas.

## Lot 4 — Panneau et accessibilité

- Implémenté dans Lumière, sous Sol et décor : groupe radio Arrêt / Douce / Houle / Tempête, une seule entrée Tab, flèches et Début/Fin, noms français et `aria-checked`. Masqué sans bassin ; désactivé et expliqué en laboratoire. Le tap du caisson reste la deuxième entrée vers la même commande.
- La préférence système plafonne l’état effectif à Douce sans effacer le mode demandé dans la composition. Houle et Tempête sont désactivées, avec « limitée à Douce ». Écouteur de préférence retiré à la fermeture ; aide complétée.
- CPU : `verify-ui-light` **40 assertions**, `verify-ui-waves` **17 assertions**, typage vert via Portly `tmp_86d96893`. Refus laboratoire et suppression du listener couverts.
- Chrome desktop et viewport mobile : sélection, annulation, flèches et changement dynamique de mouvement réduit vérifiés par `scripts/review-wave-controls.mjs` (Portly `tmp_d6923928`). [Captures et résultats](machine-vagues-2026-10-14/controls/review.json). Aucune erreur JS. La recette attend la mise à jour DOM de la préférence, distincte de la mise à jour physique.

## Lot 5 — Jeu, humeurs et voix

- Démonstration **Grosses vagues** : bassin en Houle, lapin, mochi, nuage et lettre A au yuzu. [Captures Chrome desktop et viewport mobile](machine-vagues-2026-10-14/demo/review.json), aucune erreur JS.
- `waveLift` stimule `launch` ; `waveHit` convertit l’intensité miniature vers l’échelle du stimulus `impact` existant. La frayeur et le tremblement proviennent de `MoodTracker`, sans modifier les fichiers mascotte réservés. Mouvement réduit : joie seulement.
- Ajouts à `jelly-sound.ts` limités aux types/cas `wave` et `splash` : glissement grave doux et brève chute de ton. Cadence globale de 180 ms, en plus des 800 ms par corps dans le monde. Même garde de silence que les autres voix : préférence, onglet masqué, lecture et export.
- CPU : 15 assertions nouvelles, dont joie/énergie/frayeur via la vraie API, cadence sonore, lettre flottante puis déposée au-dessus de la mascotte → `gulp` et un seul `swallow`. Aucun chemin spécial dans `trySwallow`.
- Suite complète `npm run check` et recette démo vertes : Portly `tmp_6390d96c`, [journal](machine-vagues-2026-10-14/lot-5-check.log).
- Recette audio : [appels Web Audio réels](machine-vagues-2026-10-14/sound/review.json). Activation, coupure, reprise et pause vérifiées. Limite environnement : Chrome automatisé garde `document.hidden=false` après changement d’onglet ; le masquage réel reste à essayer manuellement. L’écoute du timbre reste humaine ; des appels audio ne constituent pas une appréciation sonore.
