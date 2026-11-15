# B1 — caméra de jeu : note de relecture

Auteur : Opus (Claude), branche `opus/020-b1` (depuis `claude/019-collecte`, `877c648`), 11 novembre 2026. Relecteur attendu : Codex.

## Le problème

La caméra du jeu plonge à 45° vers le nord et suit le joueur. Rien ne l'empêchait de le perdre : derrière une maison, sous un arbre ou au pied d'une falaise, le joueur disparaissait.

Mesure avant le lot, sur les 10 292 points marchables de l'île (grille de navigation de 4 cm), joueur posé à chaque point et caméra à sa place de jeu :

| | Lieux | Joueur vu à moitié au moins | Joueur entièrement caché |
| --- | --- | --- | --- |
| Île entière | 10 292 | 86,7 % | 664 lieux (6,5 %) |
| Ville | 1 308 | 69,3 % | |
| Hors la ville | 8 984 | 89,3 % | |

Dans la ville, le joueur était donc mal vu sur près d'un lieu sur trois.

## Ce qui change

- **`src/graphics/sight-line.ts`** (nouveau) : la coupe.
  - Dans un cône autour de la ligne caméra → joueur, le décor ne garde que **16 % de ses pixels** (trame fixe à l'écran) : un toit ouvert se lit encore comme un toit, et le joueur se voit au travers.
  - Le cône se resserre vers la caméra : l'ouverture garde la même taille à l'écran. Rayon au joueur : 8,5 cm, bord fondu.
  - La coupe s'installe entre 1,2 et 4 cm devant le centre du joueur. Ce qui est à sa hauteur (la clôture qu'il longe) et tout ce qui est derrière lui reste entier.
  - **Le sol n'est jamais ouvert** : rien n'est coupé à moins de 1,2 cm au-dessus des pieds du joueur (demi-hauteur donnée par la physique, `bodyHalfHeight`). Une falaise d'un niveau, elle, s'ouvre.
  - Les ombres gardent l'objet entier (`maskShadowNode`) : pas de trou dans l'ombre d'un toit.
  - Pas de transparence triée ni de seconde passe : un `discard`, la profondeur reste écrite.
- **Une matière jumelle, portée seulement sur la ligne de visée.** Une matière qui peut écarter des pixels prive le GPU de son élimination des surfaces cachées. La première version posait le masque sur toutes les matières du décor : la recette `ville` (éditeur, personne à suivre) s'est mise à dépasser ses budgets de cadence 2 fois sur 3, contre 0 fois sur 2 avant le lot, sous la même charge. La version livrée laisse donc à chaque maillage sa matière d'origine et ne lui fait porter une jumelle masquée que lorsqu'il s'approche du cône :
  - un relevé du décor (cases de 3 cm, hauteurs occupées par maillage) est fait une fois ;
  - à chaque image, des sphères enfilées sur la ligne de visée désignent les maillages qui peuvent toucher le cône. Le choix est large exprès : un maillage choisi pour rien coûte un peu de calcul, un maillage oublié cacherait le joueur ;
  - la jumelle suit son modèle (couleur de saison, intensité et échange de la carte de lumière jour/nuit, fenêtres éclairées) ;
  - au chargement, toutes les jumelles sont portées pendant une image dessinée sans élagage, pour que leurs programmes se compilent là et non au milieu d'une marche ;
  - sans joueur suivi (éditeur, pose de meubles), rien n'est porté : le décor se dessine exactement comme avant le lot.
- **Décor habillé** : le modèle de la ville et ses détails (`town-land.ts`), les arbres, bonbons et falaises de l'île (`island-land.ts`).
- **`src/runtime/game-camera.ts`** (nouveau, sans rendu) : le cadrage en tuiles. Plongée fixe de 45°. Distance réglée pour **8 tuiles** du joueur au bord haut de l'image ; la molette rapproche jusqu'à **6 tuiles** et n'éloigne plus au-delà. Sur un écran en hauteur, la largeur décide : au moins 4,5 tuiles en travers.
- **`src/runtime.ts`** : `frameGameCamera` applique ce cadrage et le refait quand l'écran change de forme ; la ligne de visée est mise à jour à chaque image ; la sonde ne tourne que si une recette la demande (`dataset.sightProbe`) ; `dataset.sightOff` désactive la coupe pour une mesure comparée.

### Ce que le cadrage change pour le joueur

| | Avant | Après |
| --- | --- | --- |
| Distance, écran large (objectif 36°) | 1 m, soit 8,3 tuiles devant | 0,954 m, 8 tuiles |
| Molette | de 0,6 à 1,6 m (5,3 à 12,9 tuiles) | de 0,69 à 0,954 m (6 à 8 tuiles) |
| Téléphone tenu droit (390 × 844) | 1 m, 3,9 tuiles en travers, 10,7 devant | 1,142 m, 4,5 tuiles en travers, 12,1 devant, pas de zoom |

Deux écarts à la lettre du plan, à trancher par le relecteur ou le propriétaire :

1. **Le recul à la molette disparaît** (on voyait jusqu'à 12,9 tuiles). C'est la lecture stricte de « six à huit tuiles ».
2. **Sur téléphone tenu droit, on voit 12 tuiles devant**, pas 8 : à 8 tuiles, l'image ne ferait que 2,9 tuiles de large. C'était déjà 10,7 avant le lot.

Le bandeau du haut couvre environ une tuile et demie sur un écran d'ordinateur : sous le bandeau, il reste 6,3 tuiles visibles à la distance par défaut.

## Ce que les preuves établissent

### Test CPU : `scripts/verify-game-camera.ts`, 165 assertions

- Cadrage : 8 tuiles et arrêt de la molette à 6 pour quatre formats larges ; largeur minimale sur téléphone ; distance et tuiles réciproques.
- Règle de la coupe (jumeau CPU de la formule du shader) : rien sans joueur suivi ; décor ouvert sur la ligne de visée jusqu'à la caméra ; entier à côté, à la hauteur du joueur et derrière lui ; **sol entier sur 101 points** entre le joueur et la caméra ; bordure de quelques millimètres entière ; canopée et falaise ouvertes ; sol entier pendant un saut.
- Jumelles : habiller ne touche pas la matière d'origine ; séquence du chargement (une image telle quelle, une image toutes jumelles portées, une image de retour, les deux dernières sans élagage) ; en jeu, seul le toit sur la ligne de visée porte sa jumelle ; la jumelle suit couleurs, intensités et carte de lumière (reconstruite une fois) ; le maillage reprend sa matière quand le joueur s'éloigne ; `unveil` rend tout.
- Sonde, sur une petite scène dont la réponse est connue : toit nu = caché et nommé ; même toit habillé = vu ; à côté, derrière, masqué ou transparent = pas un mur ; maillage instancié lu instance par instance.

### Recette : `scripts/review-game-camera.mjs` (ajoutée au jeu `village`)

| | Avant la coupe | Avec la coupe |
| --- | --- | --- |
| Balayage, 10 292 lieux marchables | 86,7 % | **100 %** (10 278 lieux à 9 lignes sur 9, 14 lieux à 7 ou 8) |
| Tour de la ville, 6 étapes marchées au clavier, 310 relevés | 63 % | **100 %** |
| Tour de l'île (prairie, verger, plage), 4 étapes, 135 relevés | 64 % | **100 %** |
| Plongée pendant les tours | | 45,00° sur tous les relevés |
| Tuiles devant pendant les tours | | 8,00 sur tous les relevés |
| Sur la plage, à découvert | | aucun maillage ne porte la coupe |

Les étapes des tours sont des lieux que le balayage trouvait entièrement cachés avant la coupe (derrière une maison, sous un arbre). La recette vérifie aussi que le chiffre « avant » reste entre 80 et 92 % : si la sonde cessait de voir le décor, elle le dirait. Chiffres du passage du 12 novembre (GPU à 56 % au lancement, 118 s) : [`b1-camera.json`](b1-camera.json).

Images regardées : joueur derrière la maison au toit de chocolat (toit ouvert en rond, cheminée et murs lisibles autour), devant l'étal sous un arbre de la ville, sous un pêcher de l'île, au bord de la fontaine, téléphone tenu droit. Les jumelles sont indiscernables des matières d'origine hors du cône (carte de lumière comprise).

### Combien de maillages portent la coupe

Sur les 10 292 lieux du balayage : **aucun maillage dans 36 % des lieux**, 1,4 en moyenne, 16 au pire. En ville, le modèle est fusionné par matière (une seule pièce « glaçage » pour toute la ville) : dès qu'une clôture frôle le cône, la pièce entière porte sa jumelle, et **quelque chose est porté dans 94 % des lieux de la ville**. Sur l'île, ce sont surtout les canopées (37 % des lieux), petites à l'écran.

### Ce que coûte la coupe

Mesure A/B sur la page du jeu : même page, même lieu, coupe désactivée puis activée quatre fois de suite, 6 s par phase, synchronisation verticale coupée. GPU de la machine entre 83 et 100 % pendant la mesure (autres projets) : les valeurs absolues sont gonflées, l'écart reste lisible.

| Lieu | Maillages portant la coupe | Sans | Avec | Écart |
| --- | --- | --- | --- | --- |
| Derrière une maison, près de la fontaine | 10 | 20,5 ms | 22,1 ms | **+1,6 ms (+8 %)**, dans le même sens sur les quatre paires |
| Sous un arbre de la ville | 2 | 16,3 ms | 15,6 ms | dans le bruit |
| Point de départ | 3 (dont le socle de la ville) | 15,7 ms | 16,6 ms | dans le bruit (phases mêlées) |

Recette `ville` (éditeur), seule, GPU entre 78 et 96 % : 2 sur 2 avant le lot ; 1 sur 3 avec le masque sur toutes les matières ; **3 sur 3 avec les jumelles**.

### Comment lire « visible »

- **La sonde est un calcul, pas une image.** Elle tire neuf lignes de la caméra vers le corps du joueur. Une ligne passe si le maillage touché porte la coupe (même choix que le rendu) et si la formule du shader y retire plus de la moitié des pixels (en pratique 84 %). Le joueur est donc vu **à travers une trame qui garde 16 % du décor**, pas à nu.
- **Un lieu compte comme vu à partir de 5 lignes sur 9.** Le résultat ne dépend pas de ce seuil : aucun lieu n'est sous 7.
- **La sonde a été recoupée** : sa première version utilisait le lanceur de rayons de three (60 à 170 ms par lieu, 10 minutes de balayage) ; la version livrée range les triangles du décor sur une grille (moins de 2 ms par lieu). Les deux donnent les mêmes chiffres bruts sur les 10 292 lieux (86,70 %, 1 369 lieux mal vus, 654 entièrement cachés, caméra à 1 m).
- Le lien entre la formule et l'image est établi par les captures regardées, pas par un comptage de pixels.

### Suite complète

Sur le code livré, le 12 novembre :

- `npm run check` : vert (120 tests CPU dont `verify-game-camera`, build, `verify-dist`).
- `--set tout` : **35 recettes sur 35**, GPU de la machine à 86 % au départ et 88 % à la fin, 28 minutes. `ville`, `island` et `town-challenges`, fragiles sous charge depuis A6, sont passées.
- Pour mémoire, le passage précédent (masque sur toutes les matières, version abandonnée) donnait 34 sur 35 : `ville` y échouait.

## Ce qui n'est pas couvert

- **Budget du plan non vérifié.** `--set performance` a refusé de tourner à chaque essai (GPU entre 69 et 96 %, seuil 30 % ; deux fenêtres à 11 et 17 % se sont refermées avant le lancement). Le plan demande que `village-performance` ne régresse pas : **cela reste à mesurer**. Ce qui est établi à la place : l'écart A/B ci-dessus, sous charge.
- **En ville, la coupe est presque toujours portée par une pièce au moins.** Découper le modèle de la ville par maison la limiterait à la maison concernée ; c'est un travail sur le modèle, hors de ce lot.
- **Les autres gels** (habitants) ne sont pas du décor : un habitant devant le joueur le cache en partie, comme avant.
- **Fruits, fleurs, objets au sol, meubles posés dehors** : non habillés. Les fruits restent pleins dans une canopée ouverte ; un meuble haut peut cacher le joueur. Les meubles changent de matière en cours de pose (`props.ts`), ce qui demande un travail à part.
- **Décor immobile** : le relevé est fait une fois. Un décor habillé qui se déplacerait ne serait pas suivi.
- **Intérieur de la maison** : le décor du salon n'est pas habillé. Le lot porte sur la ville et l'île.
- **Ponts** : le balayage pose le joueur à la hauteur du sol, pas sur le tablier.
- **Zoom remis à zéro** quand la fenêtre change de forme.

## Ajout du 14 novembre : le budget est vérifié

`--set performance` a pu tourner le 14 novembre, GPU à 3 % au lancement, sur `opus/020-b2` (qui contient ce lot) : neuf mesures sur neuf sous le budget de 20 ms, médiane 16,7 ms, 95e centile entre 18,4 et 18,6 ms. La recette mesure le village dans l'éditeur, où aucun maillage ne porte la coupe ; le coût en jeu reste celui de la mesure A/B ci-dessus. Détail dans [la note de B2](B2-relecture.md).

## Hors de ma zone, déclaré

- `scripts/review-game-camera.mjs` (nouveau) et une entrée dans le jeu `village` de `scripts/run-recettes.mjs` : zone de Codex.
- `scripts/tests.json` : une entrée (`verify-game-camera.ts`).
- `src/sdf/field.ts` est lu (`bodyHalfHeight`), pas modifié.

`src/runtime/village-session.ts` n'est pas touché.

## Questions au relecteur

1. Le rayon (8,5 cm) et les 16 % gardés : le joueur se lit-il assez, le décor reste-t-il assez présent ? Un rayon plus petit ferait aussi porter la coupe moins souvent.
2. La molette limitée à 6–8 tuiles et la règle du téléphone : à garder, ou à remonter au propriétaire ?
3. La recette marche 10 étapes au clavier : tient-elle sous charge dans un passage complet ?
4. Le suivi de la jumelle recopie une liste fermée de propriétés (`LIVE`, `LIVE_COLOURS`, `lightMap`, `visible`). Une propriété que le jeu modifierait ailleurs manque-t-elle ?
