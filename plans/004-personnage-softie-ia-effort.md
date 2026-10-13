# 004 — Personnage : matière et animation inspirées de Softie

26 septembre 2026 · Statut : BASE IMPLÉMENTÉE, QUALIFICATION LOCALE COMPLÉTÉE ET FINITION ARTISTIQUE À POURSUIVRE.

Dernière reprise : [revue Astra et comparaison avec le vrai rendu Softie](../docs/verification/astra-personnage-2026-09-26.md). Elle remplace les limites historiques sur l'accès au rendu 3D et précise les preuves d'interaction. Les affectations ci-dessous sont la roadmap restante ; la revue Astra a effectivement été lancée à la demande du propriétaire.

Complément du lot 7 : [qualité automatique et recette dans l’app à 1024 px](../docs/verification/qualite-personnage-2026-09-25.md). La remontée d’Auto tolère maintenant une faible variation des callbacks à 60 Hz ; la scène complète a été contrôlée avec huit personnages.

Complément charge soutenue : [huit personnages en mouvement](../docs/verification/personnages-mouvement-2026-09-25.md). Cache de cage/normales des peaux, CPU total médian 8,6 → 5,0 ms sur le scénario local ; contrôles DPR 2 et quatre paires en contact. Ce complément remplace la limite précédente « mouvement continu non mesuré » pour ces scénarios précis.

## Reste à faire après ce lot

Les fonctionnalités du brief personnage sont présentes. Les points ci-dessous distinguent qualification restante et améliorations possibles ; les anciens plans 002/003 ne sont plus une liste à refaire intégralement.

| Priorité | Travail restant | IA / effort | Charge | Critère de fin |
| --- | --- | --- | --- | --- |
| P1 | Qualifier un mobile réel : 1/4/8 personnages, toucher, mouvement réduit, chauffe et reprise d’onglet | Sol / high | M, avec appareil | Cadence, mémoire et gestes observés sur l’appareil ; DPR 2 seul ne suffit pas |

Gel et inclusions, 29 septembre 2026 : fait. Recette [gel et bulles](../docs/verification/gel-bulles-2026-09-29.md). Le bleu est plus soutenu, le bord inférieur reste clair, deux reflets larges laissent le visage lisible, et les bulles gagnent en taille et en contraste sans changer le compte. Bois et minéral ont été comparés.

Paupières, 29 septembre 2026 : fait. Recette [paupières](../docs/verification/paupieres-2026-09-29.md). Le rythme retenu reste 75 / 40 / 155 ms. Fermé, l’œil est un arc sans pupille. Le studio et l’export PNG ont figé ce maintien.

Réactions, 29 septembre 2026 : vues, sans nouveau rythme. Recette [réactions](../docs/verification/reactions-2026-09-29.md). Effort, décollage, impact et joie se distinguent au gros plan. Dans le studio, un malaxage passe par la prise, le sourire au relâchement, la fermeture à l’impact, puis le sourire. Le mobile réel reste ouvert.

Travaux sortis de la liste à refaire : coût facial réduit à 0,8 ms médian dans la recette Grok ; matrice mixte et refus 456/384 qualifiés ; écarts B/O/8 résolus par correction de l'inspecteur, sans changer le maillage ; vingt cycles, cinq minutes et ZIP réels documentés. Les durées GPU matérielles restent indisponibles. Le détail des gestes et du masquage relève de la [recette Astra complémentaire](../docs/verification/astra-interactions-2026-09-26.md).

Le bois, les microtextures supplémentaires, une vraie réfraction multi-interface des bulles et la vidéo MP4 restent des extensions distinctes. Aucun de ces chantiers n’est requis pour conserver l’optimisation livrée. Les affectations IA ci-dessus sont des propositions de projet, pas des agents lancés.

## Complément Grok — 25 septembre 2026

Rapport : [qualification personnage](../docs/verification/grok-personnage-2026-09-25.md). Three reste `0.185.1`. Aucun commit.

| Lot | Avancement | Preuve |
| --- | --- | --- |
| H0 Baseline | FAIT | Huit rebonds, 901 intervalles, visage 2,0 ms, total 5,6 ms |
| H1 Visage | FAIT | Même recette, visage 0,8 ms sur trois passages ; positions float32 identiques |
| H2 Scènes mixtes | FAIT, y compris dans l’app | Refus visible 456/384, mascotte précédente conservée |
| H3 Endurance | GROK + ASTRA, scénarios locaux documentés | Vingt cycles, cinq minutes, ZIP 22 PNG ; Astra : 25 déplacements + 25 annulations admis, Undo/Redo exact, masquage natif court et reprise |
| H4 Revue Softie | Reprise visuelle effectuée, recalibrage non appliqué | Le rendu 3D public a chargé le 26 septembre ; nouvelles captures conservées |
| H5 Mobile | NON VÉRIFIÉ | Aucun appareil physique |

Résultat, captures, mesures et limites : [recette personnage](../docs/verification/personnage-softie-2026-09-25.md). La surface lisse est réservée aux personnages isolés ; la fusion garde sa grille mais partage maintenant le gel, avec des intersections et normales affinées. Un complément subdivise maintenant les contours de fusion dans le même pool GPU : [mesures et limites](../docs/verification/subdivision-fusion-2026-09-25.md). Les critères ci-dessous restent le brief de départ, et la recette précise exactement les vérifications réalisées.

Ce plan devient la priorité pour le personnage et précise les anciens plans 002/003. Demande : rapprocher sa qualité de [Softie](https://softie.520ai.site/), particulièrement le gel, les petites bulles internes et les transitions des yeux. **Visage limité aux yeux, à une bouche et aux sourcils. Aucune joue, pommette, rougeur, nez ni accessoire.**

## Direction visuelle

Conserver notre goutte bleue en un seul volume. Chercher une silhouette douce, une peau de gel lisse, des reflets larges et une profondeur colorée où de petites inclusions restent visibles. La « texture » recherchée vient d’abord de l’optique et des inclusions ; ne pas transformer le personnage en surface granuleuse ou nacrée.

Le rendu Softie réellement chargé le 26 septembre montre une silhouette arrondie, deux grands reflets et de nombreuses petites bulles de tailles et profondeurs apparentes variées. La capture ci-dessous est prise pendant une fermeture des yeux, sans accessoire. Elle remplace l'ancienne référence de travail ; elle ne mesure pas la durée des transitions. La comparaison dynamique reste un critère avant tout réglage du rythme des paupières.

![Référence Softie 3D du 26 septembre](/Volumes/Dev/Code/Jelly-text/artifacts/astra-personnage-2026-09-26/softie-live.png)

## Point de départ vérifié dans notre code

| Avant | Après attendu | Pourquoi |
| --- | --- | --- |
| Joues dans `FacePose`, géométrie et planche UI ; aucun sourcil | Un visage composé uniquement d’yeux, bouche et sourcils | Respecter le brief dans toutes les représentations. |
| Yeux et pupilles principalement aplatis par `eyeOpen` | Fermeture continue vers une courbe de paupière, puis réouverture souple | Faire lire une fermeture d’yeux, sans disparition ni disque écrasé. |
| `mouthOpen` déplace une courbe tubulaire | Sourire fermé et bouche ouverte lisiblement distincts | Une vraie pose de surprise/effort sans ajouter d’autres traits. |
| Surface à cellule fixe de 5,4 mm | Silhouette et normales régulières au cadrage rapproché | La résolution des pixels ne corrige pas le contour du volume. |
| Bulles corrigées en taille, mais 3/6 par mascotte courante | Petites inclusions nombreuses juste assez pour faire lire le gel | Valider leur visibilité à travers la matière avant leur quantité. |
| Matériau transmissif déjà présent | Calibration cohérente de réfraction, absorption, rugosité et éclairage | Éviter de simplement monter le brillant ou d’ajouter du bruit. |

Les corrections de rotation, d’horloge interactive et d’échelle des bulles sont conservées. La physique hybride reste la base.

## IA, effort et ordre des lots

Les modèles ci-dessous sont des affectations proposées dans Codex, pas des agents déjà lancés. **Effort** désigne le réglage de raisonnement ; **charge** désigne la complexité relative : S ciblée, M plusieurs modules/itérations, L travail exploratoire avec qualification visuelle. Ce ne sont pas des estimations de durée automatique.

| Lot | Livrable | IA recommandée | Effort | Charge | Dépendance |
| --- | --- | --- | --- | --- | --- |
| 0 | Référence dynamique, scène témoin et baseline | GPT-6 Astra | high | S | — |
| 1 | Visage minimal : retirer joues, ajouter sourcils | GPT-6 Sol | high | M | 0 |
| 2 | Silhouette et normales plus douces | GPT-6 Astra | xhigh | L | 0 |
| 3 | Gel profond : optique et lumière | GPT-6 Astra | xhigh | L | 2 |
| 4 | Bulles internes réellement lisibles | GPT-6 Astra | high | M–L | 3 |
| 5 | Paupières et fermeture/réouverture des yeux | GPT-6 Astra | high | M–L | 1, 2 |
| 6 | Expressions et mouvement du corps coordonnés | GPT-6 Astra | high | M | 5 |
| 7 | Intégration, qualité adaptative et recette | GPT-6 Sol ; revue visuelle Astra | high | M | 3, 4, 6 |

Ordre d’exécution conseillé : **0 → 1 → 2 → 3 → 4 → 5 → 6 → 7**. Travailler par lot avec comparaison avant/après ; ne pas demander une réécriture globale dans un seul prompt. Astra est réservé aux arbitrages visuels/physiques et aux shaders ; Sol convient au nettoyage borné et à la qualification après fixation des critères. Ce choix est un jugement de projet, cohérent avec les [rôles des modèles documentés par OpenAI](https://developers.openai.com/api/docs/guides/latest-model) et les [efforts de Sol](https://developers.openai.com/api/docs/models/gpt-6-sol).

## Briefs d’exécution

### 0 — Référence et comparaison contrôlée

Observer Softie au repos, en fermeture/réouverture, sous prise et après relâchement. Capturer une courte séquence plutôt que déduire le mouvement d’une image. Préparer notre scène : une mascotte seule, face/trois-quarts/profil, cadrage rapproché, éclairage et couleur figés ; compléter par une vue sur notre bois. Comparer les personnages à une taille apparente similaire pour ne pas confondre zoom et qualité.

Figer la version Three pour cette série. Si la migration r186 est retenue, la faire dans un changement distinct avant le lot 2 puis refaire la baseline ; elle ne doit pas se mélanger à la calibration artistique ni devenir un prérequis indéfini.

**Acceptation :** références identifiées, captures actuelles et paramètres reproductibles ; contrôle dynamique des yeux effectué. Mesurer les performances de départ sur la machine de recette sans annoncer une performance mobile.

### 1 — Seulement les traits demandés

Supprimer la géométrie des joues, le paramètre `cheek` et sa propagation, ainsi que les joues de la planche d’expressions. Introduire deux sourcils fins et arrondis, dont hauteur, inclinaison et courbure peuvent évoluer séparément. Garder un seul propriétaire de pose. Les pupilles/reflets restent des éléments des yeux ; aucune décoration autour.

Fichiers principaux : [mascot.ts](/Volumes/Dev/Code/Jelly-text/src/graphics/mascot.ts), [expression.ts](/Volumes/Dev/Code/Jelly-text/src/graphics/expression.ts), [expression-board.ts](/Volumes/Dev/Code/Jelly-text/src/ui/expression-board.ts), tests correspondants.

**Acceptation :** huit poses lisibles et cohérentes entre scène et planche ; aucune joue ; sourcils attachés au corps pendant rotation et étirement, sans traverser les yeux.

### 2 — Rondeur et continuité

Distinguer facettes du contour, défauts de normales et proportions de la goutte. Comparer 5,4 et 2,7 mm sur la mascotte seule, avec budget GPU/mémoire explicite. Préserver les plafonds de briques et la qualité des lettres. Une baisse globale de taille de cellule ne doit pas être retenue sans mesure. Si elle est trop coûteuse, proposer une solution de surface dédiée compatible avec le champ de déformation et le picking existants.

**Acceptation :** silhouette régulière face/profil/trois-quarts et pendant compression ; pointe douce, base ronde, pas de seconde bosse ; aucune divergence entre surface, clic et visage. Vérifier O/B/8 si le changement touche le maillage commun.

### 3 — Le matériau de gel comme priorité artistique

Calibrer ensemble environnement de studio, taille/position des reflets, absorption bleue, épaisseur optique, transmission et couche de surface. Viser des bords lumineux, un intérieur coloré et une épaisseur lisible. Tester une grille derrière la mascotte pour distinguer vraie réfraction et simple aspect brillant. Comparer sous lumière neutre puis sur le bois de l’app.

Fichiers : [jelly-material.ts](/Volumes/Dev/Code/Jelly-text/src/graphics/jelly-material.ts), [environment.ts](/Volumes/Dev/Code/Jelly-text/src/graphics/environment.ts), [lighting.ts](/Volumes/Dev/Code/Jelly-text/src/graphics/lighting.ts), [gpu-mesher.ts](/Volumes/Dev/Code/Jelly-text/src/sdf/gpu-mesher.ts).

Une microvariation de rugosité reste optionnelle, seulement si un gros plan justifie son apport ; elle doit suivre les coordonnées de repos du corps. Préserver le matériau des lettres ou qualifier explicitement son changement s’il est partagé.

**Acceptation :** comparaison à taille apparente égale où gel, épaisseur et grands reflets se lisent ; pas de voile uniforme, de miroir dur, de grain scintillant ni de reflets qui masquent tout le visage. Tests tailles .5/1/2 et déformation lente.

### 4 — Inclusions internes

Vérifier d’abord que les passes de transmission/composition permettent de voir les bulles à travers le corps. Une sphère transparente d’indice proche de 1 placée dans le mesh n’est pas, à elle seule, une validation d’une bulle d’air dans du gel.

Conserver la convention d’échelle corrigée. Comparer des distributions déterministes de **6, 16, 32 puis éventuellement 64 bulles sur la mascotte seule** : candidats de test, pas nouveaux défauts. Varier discrètement tailles et profondeur, avec majorité de petites bulles et quelques inclusions plus lisibles. Elles suivent la déformation et restent intérieures. Pas de dérive aléatoire ou de paillettes ajoutées pour les rendre visibles.

Fichier principal : [bubbles.ts](/Volumes/Dev/Code/Jelly-text/src/graphics/bubbles.ts). Requalifier la capacité globale si le compte retenu change ; dégrader la densité de manière stable pour plusieurs mascottes. Les bulles statiques peuvent rester en mouvement réduit.

**Acceptation :** inclusions visibles au cadrage normal et en profondeur, sans fuite hors du corps ni popping ; coût mesuré sur 1/4/8 mascottes. Retenir la plus faible densité visuellement convaincante.

### 5 — Fermeture des yeux

Faire évoluer la forme de l’œil vers un arc fermé au lieu de conserver une ellipse écrasée. Masquer progressivement la pupille de façon cohérente avec la fermeture. Distinguer clignement bref, yeux plissés satisfaits et sommeil ; les sourcils accompagnent ces intentions avec une amplitude retenue.

Point de départ à ajuster visuellement, **pas mesure de Softie** : fermeture 60–90 ms, maintien 20–50 ms, réouverture 120–180 ms. La réouverture est plus douce que la fermeture. Éviter le double lissage qui empêche l’œil de se fermer complètement. Une interaction survenant au milieu d’un clignement repart de la pose courante, sans saut.

**Acceptation :** œil ouvert → mi-clos → fermé → rouvert continu à vitesse normale et au ralenti ; fermeture complète, pas de pupille qui dépasse, pas de géométrie inversée. Cohérence aux cadences 30/60/120 Hz, pause et replay.

### 6 — Une personnalité portée par ces trois traits

Affiner une courte chaîne : curiosité au pointeur → yeux plissés sous pression → surprise au décollage → fermeture à l’impact → sourire pendant la récupération. Faire dépendre l’intensité des réactions de la prise/impact existants. La bouche doit offrir un sourire fermé et une ouverture reconnaissable ; les sourcils expriment curiosité, effort et détente.

Conserver l’horloge de simulation et les priorités. Les transitions restent interruptibles ; le corps répond immédiatement au geste. Ajuster compression, allongement et amortissement avec le visage, sans réécrire le solveur ni ajouter un mouvement perpétuel au repos.

**Acceptation :** aucune cassure effort → impact → joie ; trente prises/rebonds cohérents, deux mascottes indépendantes, visage toujours solidaire de la surface. En mouvement réduit, conserver les expressions informatives et retirer les animations autonomes.

### 7 — Qualification et livraison

Réutiliser les tests expression, mascotte, bulles, moteur et replay ; ajouter seulement les régressions utiles de fermeture complète, interruption et absence de joues. Exécuter `npm run check` via Portly. Vérifier le rendu dans l’app, un PNG et un clip relu/exporté, puis le niveau Éco et plusieurs personnages. Ne mettre en cache les mises à jour faciales que si le profil le justifie.

**Acceptation :** captures comparables et séquences normales/ralenties conservées ; coût p50/p95 et mémoire documentés avant/après sur la même machine ; limites mobile annoncées tant qu’un appareil réel n’a pas été mesuré. Une suite de tests verte ne suffit pas à déclarer le personnage proche de Softie : le rendu en mouvement est le critère principal.

## Jalons

- **A — Matière convaincante :** lots 0 à 4. Personnage lisse, gel profond, bulles lisibles, visage épuré.
- **B — Visage vivant :** lots 5 et 6. Fermeture des yeux et expressions continues avec le corps.
- **C — Intégration fiable :** lot 7. Export/replay/qualité adaptative vérifiés.

Le sol, la refonte générale des menus, la vidéo MP4, les polices, les mini-jeux et les avatars restent hors de cette roadmap personnage. Le sol peut servir à évaluer le matériau sans devenir un chantier parallèle.
