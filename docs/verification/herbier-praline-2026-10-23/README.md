# L'herbier de praliné — 23 octobre 2026

Parcours du [plan 017](../../../plans/017-vivre-au-village-bonbon.md#première-tranche-recommandée--lherbier-de-praliné), implémenté et qualifié dans Chrome installé sur Mac. Les vérifications finales utilisent le build de production `index-DxR51Jxs.js`, servi par Portly sur le port 5275.

## Le parcours livré

Trois feuilles de biscuit sont visibles sur terre ferme, près de la berge du pont nord, d'un arbre et du salon de thé. Quand les solides du décor changent, les chemins déjà qualifiés sont contrôlés ; un obstacle ajouté sur un chemin déclenche un nouveau placement. Les tests couvrent notamment des meubles placés sur les trois emplacements initiaux. Le placement utilise les solides, les eaux et la grille de navigation existants.

L'action Observer ajoute une nervure au carnet. Ramasser un spécimen est facultatif et limité à une fois par feuille ; les poches pleines ne bloquent pas l'observation. Les trois dessins réunis forment une tasse et indiquent le salon de thé. Le joueur y choisit un goûter à la noisette ou au cacao, puis reçoit un cachet de feuille. Celui-ci peut être installé, tourné, rangé, annulé/rétabli et partagé comme les autres meubles.

Observations, premier goûter et cadeau reçu sont trois étapes persistantes distinctes. Les changements de jour n'effacent aucune de ces étapes. Le commentaire d'une feuille change chaque jour ; la feuille reste examinable une fois le parcours terminé. Dragée fournit un indice optionnel, aussi disponible dans le carnet, sans nécessité de rencontrer l'habitante.

La saison est dérivée du jour du village, avec sa bascule à 5 h. Hors praliné, le carnet propose une promenade souvenir : elle ajoute les feuilles au village courant sans changer sa composition ni l'horloge. Elle ne redonne pas un cadeau déjà reçu.

## Vérifications terminées

| Vérification | Résultat | Preuve |
| --- | --- | --- |
| Règles, sauvegarde et placement | **117 assertions réussies** | `npm run test:herbarium`, Portly `tmp_3908bfb0` |
| Tests généraux, types, build et fichiers de distribution | **Réussi** | `npm run check`, Portly `tmp_237b86d4` ; 47 assets validés |
| Chrome installé, parcours réel au clavier | **Réussi** | Portly `tmp_3908bfb0`, [herbarium.json](herbarium.json) : marche continue entre les feuilles, reprise après rechargement et changement de jour, puis reprise après le goûter |
| Cachet exposé et partage | **Réussi** | Même recette : installation tournée, annulation/rétablissement, ouverture dans un contexte neuf sans transfert des observations privées |
| Téléphone simulé, 390 × 844 et 320 × 640 | **Réussi** | Même recette : Éco et mouvement réduit, Action au doigt, carnet sans débordement, boutons ≥ 44 px, poches pleines et cadeau au courrier |
| Récupération du cadeau et hiver | **Réussi** | Même recette : place libérée dans les poches puis récupération au courrier ; promenade souvenir à la date du 2 décembre |
| Activités existantes | **Réussi** | Même job, [activities.json](activities.json) : arbre, pêche réussie et ratée, luciole, trésor |
| Cinq trouvailles au clavier, jeter et reprendre | **Réussi** | Même job, [keyboard.json](keyboard.json) |

Les tests CPU couvrent les six ordres possibles des feuilles, la migration des anciennes sauvegardes sans perte des pépites ou poches, les données invalides, la préservation d'une version future de sauvegarde, le changement de saison à 5 h, les poches pleines et même la saturation du courrier. Les tests de catalogue passent de 30 à 32 descriptions et de 16 à 17 meubles : les entrées initiales sont conservées, puis viennent le spécimen et le cachet.

La recette vérifie aussi le retour du focus au bouton Carnet. E reste utilisable après sa fermeture ; Entrée conserve l'activation native d'un bouton, et les champs ou autres panneaux gardent leurs touches. Les observations et le goûter sont contrôlés dans le stockage immédiatement après l'action, sans attendre le délai d'enregistrement courant. Une pêche nocturne après les trois observations vérifie que le salon adjacent ne vole pas l'action Pêcher ; rejoindre sa porte permet ensuite de goûter.

## Mesures et recette générale

La première passe des 22 recettes Chrome de `run-recettes --set tout` a réussi **20 scénarios sur 22** (Portly `tmp_1cbdf8a5`) ; le [rapport brut](general-results.json) conserve les deux échecs. La recette `village-herbarium` rejoint les ensembles `village` et `tout`.

- L'action Goûter masquait Pêcher près du salon. Le choix de cible compare maintenant les distances aux actions existantes, tout en conservant Pêcher face à l'eau avec une canne. Cela préserve également la capture des lucioles près d'une feuille.
- La fixture clavier apparaissait à la position d'un petit objet, trop près de l'eau pour la mascotte. Son départ est maintenant le point sec voisin de la grille, avec une assertion de dégagement de 3 cm. Les cinq ramassages, compteurs et gestes jeter/reprendre restent inchangés et passent réellement au clavier.

Après ces corrections, `npm run check` a été relancé avec succès, puis l'herbier, les activités, le clavier et les six profils de performance ont été rejoués **sur le build final** dans le job `tmp_3908bfb0` (465 s, sortie 0). Il ne s'agit pas d'une seconde passe complète des 22 scénarios ; les rapports finaux ci-dessus documentent les requalifications ciblées.

Mesures WebGPU à 1280 × 860, 180 images par profil après chauffe, sans autre recette exécutée en parallèle. [Rapport complet](performance.json) :

| Profil | Dehors | Médiane | p95 |
| --- | --- | --- | --- |
| Auto, jour | 3 habitants | 16,7 ms | 17,5 ms |
| Auto, nuit | 3 habitants | 16,7 ms | 17,5 ms |
| Équilibrée, jour | 3 habitants | 16,7 ms | 18,2 ms |
| Équilibrée, nuit | 3 habitants | 16,7 ms | 18,6 ms |
| Éco, jour | 2 habitants | 16,7 ms | 18,2 ms |
| Éco, nuit | 2 habitants | 16,7 ms | 18,3 ms |

Le placement initial construit une grille de navigation synchroniquement. Deux profils Node sur ce Mac très chargé ont pris environ 1,47 s et 7,99 s pour un calcul complet ; ce coût reste une limite au chargement ou si un meuble coupe un chemin. Le cache évite de refaire la grille pour un changement éloigné : une mise à jour avec un meuble hors chemin a pris 3,1 ms (Portly `tmp_b27331fe`). Ces durées CPU ne sont pas des mesures de cadence du navigateur. Aucun calcul de placement ne tourne à chaque image.

**Mise à jour du 24 octobre :** ce calcul est maintenant exécuté dans un Worker et ne bloque plus le fil de chargement. Le coût CPU historique ci-dessus reste conservé ; voir les [tests et mesures du placement en arrière-plan](../herbier-placement-2026-10-24/README.md).

## Captures contrôlées

- [La feuille dans la ville](01-feuille-dans-la-ville.jpg)
- [Les nervures forment une tasse](02-la-tasse-reconstituee.jpg)
- [Le cachet installé](03-cachet-expose.jpg)
- [Le carnet à 320 px](04-carnet-320.jpg)
- [Le cadeau attend au courrier](05-cadeau-au-courrier.jpg)

La vue 320 px a été reprise après 1,6 s pour laisser disparaître la surbrillance tactile native de Chrome (Portly `tmp_fc2a314b`). Cette vérification visuelle utilise une fixture d'herbier terminé ; le parcours tactile complet avec poches pleines reste documenté dans `herbarium.json`.

## Périmètre technique

La sauvegarde `jelly-village-v1` reçoit un sous-état `herbarium` versionné ; un ancien village reçoit un carnet vide. La progression privée n'entre pas dans la composition partagée. Le cachet utilise l'identifiant décoratif `leafstamp` et une collision `post` existante. Aucun changement du cœur physique, des moteurs ou du SDF.

Les feuilles, les fragments de nervures et le cachet sont construits en code ; le carnet utilise des SVG. Aucun nouveau modèle, texture ou son binaire. Cette tranche livre la promenade praliné ; les autres promenades saisonnières et l'utilisation du cachet pour graver des goûters restent des propositions des plans 017–018.

Les vues téléphone sont des émulations Chrome sur Mac, pas des mesures sur téléphone physique.
