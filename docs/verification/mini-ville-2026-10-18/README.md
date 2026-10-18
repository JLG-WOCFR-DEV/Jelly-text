# Mini-ville en sucre : plan, physique, maquette et statue lumineuse — 18 octobre 2026

Cette section conserve la recette historique C3/C2 ; les valeurs et limites initiales ci-dessous précèdent la passe artistique. Voir la mise à jour 014 en fin de page.

Plan 013, parties de Claude : C3 (plan et physique) et C2 (statue en SSS et fontaine). Une maquette Blender a aussi été générée depuis le plan, pour vérifier la ville dans l'app ; la passe artistique revient à Codex (plan 014).

## Implémenté

- **`src/physics/town-layout.ts`**, source unique des dimensions. On y trouve :
  - le socle de 1,4 × 1 m ;
  - une rivière en S en trois biefs, chacun avec son courant (sud, ouest, sud) ;
  - deux ponts, la place et sa fontaine, 13 bâtiments, 11 arbres, des bonbons, des bancs et des poteaux.
  
  `townBanks()` calcule les berges (le socle moins la rivière : 4 rectangles). `scripts/export-town-layout.mjs` écrit `assets/town/layout.json` pour Blender ; l'option `--check` est lancée par `npm test`.
- **Physique** (`townSolids`, `sceneWaters`) :
  - berges sautables ;
  - deux ponts en arche à vide dessous, que les deux décors partagent désormais (`bridgeSolids`) ;
  - maisons : murs sautables et **toits à deux pans où l'on marche jusqu'au faîte** ;
  - **tour de l'horloge à escalader** jusqu'en haut ;
  - **halle ouverte** sous laquelle on passe ;
  - margelle, piédestal et statue de la fontaine.
  
  L'eau est devenue générique (`World.setWaters`) : des biefs avec courant et des bassins ronds calmes. Une mascotte enjambe la margelle et **patauge dans la fontaine**.
- **Maquette** (`scripts/build-town.py`, avec le kit partagé `scripts/candy_kit.py`) :
  - maisons avec pignons, toits en chocolat ou en fondant alignés sur les rampes physiques, porte, fenêtres et cheminée en sucre d'orge ;
  - boulangerie et pâtisserie avec auvents rayés, croissants et gâteau-cerise ;
  - salon de thé avec sa tasse géante ;
  - tour avec horloge, dôme rose et cerise ;
  - halle sur colonnes rayées ;
  - fontaine, bancs en réglisse, arbres, bonbons, ponts.
  
  La maquette initiale faisait 98 992 polygones et 14 meshes. Son `src/assets/town.glb` (4,5 Mo) est chargé seulement au premier affichage.
- **Statue du fantôme en SSS lumineux** (`createGhostStatue`) :
  - la surface est celle du vrai fantôme (`mascotRestPoint`), à l'échelle 1,5 ;
  - l'**épaisseur locale** est calculée au chargement en sondant le champ de distance (`sdMascotUnit`) le long de la normale intérieure ;
  - le shader TSL combine une transmission à contre-jour (`pow(dot(V, −(L + 0,35 N)), 3)` pondéré par `1 − épaisseur`), une diffusion « wrap », un halo chaud près de la silhouette, là où le sucre est fin, et une lueur interne qui respire sur l'horloge de simulation ;
  - aucune passe de rendu supplémentaire.
- **Fontaine** : eau calme avec des anneaux, et 6 jets de 48 gouttes instanciées qui tombent dans le bassin.
- **Décor « Mini-ville en sucre »** dans Décor, et scène **Mini-ville** : le fantôme sur la place, un bonbon près de la halle, un J qui descend la rivière.

## Vérifié dans le navigateur

`scripts/review-ville.mjs`, Chrome avec WebGPU :

- `01-mini-ville` : vue d'ensemble (p95 17,5 à 18,7 ms, médiane 16,7 ms sur le desktop de référence).
- `02-fontaine-statue` : en Incarner, le fantôme marche jusqu'à la fontaine, enjambe la margelle et patauge sous la statue.
- `03-statue-gros-plan` : la statue lumineuse, avec son halo et sa lueur interne, et les gouttes des jets.

Aucune erreur JavaScript ni réseau. Les rendus Blender `blender-*.png` ont servi à l'autocritique (poteaux qui chevauchaient un bonbon ou un arbre, budget de polygones dépassé à 152 000, corrigé).

## Testé sur CPU

`verify-town` (54 assertions) :
- berges et rivière couvrent le socle sans trou ni chevauchement, et chaque bâtiment est au sec ;
- trois courants dans le bon sens ;
- deux ponts traversés à sec jusqu'au sommet de l'arche ;
- toit jusqu'au faîte, tour escaladée jusqu'en haut, passage sous la halle ;
- baignade dans la fontaine en eau calme.

`verify-candy` repasse après la généralisation de l'eau. Puis `export-town-layout --check` et `npm run check`.

## Limites initiales, avant la passe 014

- **Lumière cuite façon GI (C1)** : pas encore faite. Comme prévu, elle sera cuite sur les modèles définitifs, après la passe artistique de Codex.
- Le contre-jour de la statue n'a pas été capturé : la caméra de la recette est du côté de la lumière. La lueur et le halo restent visibles sous tous les angles.
- Le GLB fait 4,5 Mo : la compression Draco est confiée à Codex.
- Pas de barrières ni de lampadaires dans la maquette (plan 014).


## Mise à jour 014 — modèles définitifs et jeu

La passe de Codex est décrite lot par lot : [X0 Draco](../014-x0-draco/README.md), [X1 maisons](../014-x1-maisons/README.md), [X2 signatures](../014-x2-signatures/README.md), [X3 jardins et objets](../014-x3-objets/README.md), [X4 défis](../014-x4-defis/README.md), [X5 recette finale](../014-x5-recette/README.md).

Les maisons possèdent des murs arrondis, toits chocolat en carrés ou fondant festonné, portes en arc et fenêtres à petits bois. Les boutiques ont leurs vitrines garnies ; la tasse, le gâteau et la tour ont leurs détails définitifs. Cinq jardins, quatre lampadaires et trois formes de bonbons complètent les arbres, bancs et poteaux. Aucun actif externe n’a été ajouté.

**107 550 polygones sources, 14 meshes, GLB Draco 563 896 octets** : le poids de 4,5 Mo indiqué dans la recette historique est résolu. Les décodeurs sont locaux. Les trois décors ont été vérifiés après compression. `verify-town` compte désormais **72 assertions**, dont les passages des barrières ; les 198 sondes Blender restent à 1,5001 mm maximum. Les défis sont vérifiés avec la vraie physique et avec les touches du navigateur.

La recette finale étend `review-ville.mjs` aux cinq signatures, au toit, aux deux tabliers et à un contre-jour de la statue, sans changer sa matière ni les eaux. Mesures finales : **p95 17,1 ms avec une mascotte, 18,6 ms avec quatre ; médiane 16,7 ms** pour les deux, sur trois fenêtres de 180 images après chauffe, en 1280 × 860 et profil auto. Les fenêtres et captures sont consignées dans [X5](../014-x5-recette/README.md).

Restent ouverts : la comparaison X3 à la planche originale, absente du worktree ; l’indice X4 masqué pendant la transaction Incarner par une règle d’interface hors périmètre ; les collisions des grandes décorations de toiture, hors des ajouts de solides autorisés. **C1 reste confié à Claude**, sur ces modèles définitifs. Aucune lumière cuite n’a été ajoutée ici.
