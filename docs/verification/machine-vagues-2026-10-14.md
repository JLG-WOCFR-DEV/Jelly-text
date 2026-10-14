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

## Lot 6 — Qualification

### CPU et déterminisme

`npm run check` final vert via Portly `tmp_d21c9907` : tests existants, tests bassin/vagues/jeu/panneau, TypeScript, production et distribution. [Journal complet](machine-vagues-2026-10-14/lot-6-check.log). Le build conserve son avertissement de taille du bundle principal.

Même banc Node que le lot 0, 120 images de chauffe et 780 mesures :

| Mesure CPU médiane | 3 corps | 8 corps | Cible |
| --- | ---: | ---: | ---: |
| Champ haute qualité, 4 pas / image 60 Hz | 0,101 ms | 0,100 ms | ≤ 0,4 ms |
| Bassin complet : maillage, normales, texture, pale | 0,339 ms | 0,337 ms | ≤ 0,6 ms |
| Poussée, un pas | 0,00071 ms | 0,00146 ms | mesure séparée |
| Bassin avant travaux | 1,718 ms | 1,604 ms | référence lot 0 |

[Données CPU finales](machine-vagues-2026-10-14/final-cpu.json). Ces micro-mesures excluent GPU, collisions et composition graphique complète.

[`qualify-water.ts`](../../scripts/qualify-water.ts), exécuté avec le banc de mesure dans Portly `tmp_ed45922e` :

- Vrai `ReplayClock` sur un clip de **10 secondes**, quatre changements de mode, deux relectures à 60 Hz puis à 30 et 120 Hz : **instantanés du monde strictement identiques**, 2 400 pas, positions identiques (mieux que 1e−6).
- **Dix minutes simulées en Tempête, huit corps** : tous les champs et corps finis, aucune traversée de paroi. Énergie moyenne du régime établi 5,5430e−5, moyenne finale 5,5533e−5, ratio **1,00185**. Crête échantillonnée chaque seconde 4,92 mm, sous le plafond théorique 14 mm ; le test des modes balaie aussi les phases entre ces échantillons.
- Trente retraits/remises du bassin libèrent et recréent le champ, sans conserver les anciens ticks.

[Résultats CPU et positions brutes](machine-vagues-2026-10-14/qualification-cpu.jsonl). Cette tenue accélérée ne prouve pas à elle seule la tenue GPU ; la recette temps réel est séparée.

### Navigateur, tenue réelle et ressources

[`qualify-waves.mjs`](../../scripts/qualify-waves.mjs), Portly `tmp_8fdf6537`, Chrome 155, macOS, 1280 × 860, DPR 1, 10 cœurs annoncés par le navigateur. **Huit corps, Tempête, qualité Élevé**, dix minutes réelles : horloge simulée de 5,807 à 616,892 s, 19 844 intervalles d’image conservés. Aucune pause de sécurité, valeur non finie ni erreur JavaScript.

- Géométries **117**, textures **46** pendant toute la tenue. Après vingt cycles de retrait/remise : **125 / 46**, identiques du deuxième au vingtième cycle. Buffers applicatifs **77 674 544 octets**, identiques aux mêmes points. Le premier changement de décor introduit huit géométries supplémentaires, puis le compteur plafonne ; aucune croissance répétitive observée. Ces compteurs couvrent les ressources suivies par Three et les buffers applicatifs, pas toute la mémoire du pilote GPU.
- **Médiane 33,3 ms, p95 35,2 ms**, maximum 52 ms. La cible ≤ 20 ms est **non atteinte en Élevé**. Le job retourne volontairement 1 sur cette acceptation, tout en terminant la tenue et les cycles ; ce n’est pas une erreur d’exécution du moteur.
- [Rapport et captures début/fin/cycles](machine-vagues-2026-10-14/qualification-browser/review.json).

### Charge graphique, réserve de performance

[`profile-waves.mjs`](../../scripts/profile-waves.mjs), Portly `tmp_7a0b1247` : chaque mode est mesuré pendant vingt secondes après une minute de chauffe avec huit corps en Tempête, pointeur hors des gelées. Même hôte et viewport ; adaptateur annoncé **Apple / metal-3**.

| Mode | Médiane image | p95 image | Caustiques effectives |
| --- | ---: | ---: | ---: |
| Élevé | 33,3 ms | 35,0 ms | 1 024 px |
| Auto | 33,3 ms | 35,0 ms | 256 px |
| Éco | 33,3 ms | 34,8 ms | 256 px |

[Profils, mesures par étape et captures](machine-vagues-2026-10-14/profiles/review.json). Le CPU relève environ 0,9 ms de physique, 0,3 ms de maillage et 1,7 ms de soumission de composition en médiane en Élevé. Les timestamps GPU disponibles relèvent **8,6 ms médians / 10,7 ms au p95 pour le maillage des gelées** ; ils ne mesurent pas la totalité de la composition GPU. Le regroupement des gelées contre la paroi déclenche leur chemin de surface commune, distinct du maillage d’eau.

**Blocage d’acceptation du lot 6 sur l’environnement fourni : le p95 ≤ 20 ms n’est pas atteint**, même après réduction automatique du rendu. Les budgets CPU propres à l’eau sont tenus, la tenue et les cycles de ressources sont validés. La piste restante est le coût GPU de la scène de gelées regroupées ; elle demande une optimisation et une nouvelle qualification, pas un changement des chiffres ni une annonce de 60 images/s. Les fichiers mascotte réservés restent intacts.

### Lecture, export et son dans Chrome

Même job `tmp_7a0b1247`, recette audio corrigée pour ouvrir un contexte Chrome explicite : activation → **42 départs d’oscillateur**, coupure → **42** inchangés, reprise → **66**, pause de l’eau et du son immobile. Deux lectures du clip enregistré terminées ; **aucun départ sonore pendant lecture ou export**. Les trois oscillateurs d’une voix comptent pour trois départs.

Export réel de **2 085 ms**, **64 PNG à 30 i/s**, **1080 × 857**. Tous les CRC de l’archive sont valides. Le manifeste, le clip, les première et dernière images et l’empreinte de l’archive sont conservés dans [les preuves audio/export](machine-vagues-2026-10-14/sound/review.json) ; l’archive de 81 Mo n’est pas dupliquée dans Git. [Contrôle ZIP](machine-vagues-2026-10-14/sound/export-verification.json). Les images exportées ont été ouvertes et inspectées.

Chrome automatisé garde encore `document.hidden=false` après le changement d’onglet ; **le silence d’un onglet réellement masqué n’est pas qualifié par cette recette**. La garde existante reste branchée. L’appréciation du timbre nécessite une écoute humaine.

### État livré et recette humaine restante

| Lot | État | Commit |
| --- | --- | --- |
| 0 | Référence mesurée et capturée | `928b657` |
| 1 | Champ, couplage et stabilité CPU vérifiés | `88a54ca` |
| 2 | Commande, source et déterminisme vérifiés | `4fb3fdf` |
| 3 | Rendu et tap vérifiés ; lecture du retour de vague à confirmer | `5d7a819` |
| 4 | Panneau, clavier, annulation et mouvement réduit vérifiés | `f13b848` |
| 5 | Démo, humeurs, voix et avalement vérifiés | `9444564` |
| 6 | Qualification livrée ; cible p95 non atteinte sur cet hôte | commit de livraison |

- **À regarder en mouvement** : dans Grosses vagues, face puis trois-quarts, suivre une crête jusqu’au bord puis son retour. La réflexion est prouvée sur CPU ; les captures prouvent la propagation et le sillage, sans clore complètement la lisibilité du rebond.
- **À essayer sur téléphone réel** : tap du caisson, glissement et lisibilité. Les captures 390 px ne valent pas un essai matériel ni une qualification de cadence mobile.
- **À écouter et masquer réellement** : sons d’eau, préférence sonore et arrêt des départs dans un onglet masqué.
- **À reprendre pour lever la réserve** : optimisation du p95 à huit corps, puis nouvelle mesure sur le même poste. Aucun objectif GPU annoncé atteint.

La recette `SCENE="Grosses vagues" node scripts/review-waves.mjs` est prête à être relancée via Portly ; sa sortie par défaut est maintenant `review/`, afin de conserver les preuves de référence. Aide et README mis à jour. Les six fichiers réservés à la mascotte n’ont aucune différence depuis `1ac1d25` ; `jelly-sound.ts` contient seulement les nouveaux types et cas sonores. Aucun push.
