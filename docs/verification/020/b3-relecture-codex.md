# B3 — relecture de Codex

17 novembre 2026. Branche `codex/020-relecture-b3`, partie de `opus/020-b3` à `b70e915` (lot `2580307`, base `5f0cef2`). Relecture de la règle des chemins, du shader `IslandLand.paint()` et de la recette. Travail et serveur Portly dans le worktree Codex, port 5274.

## Avis

**Avis favorable au code B3, sans P1 ni P2 identifiés. Cadence non qualifiée.** Les quatre saisons, le sable, les falaises et la ligne d'écume sont lisibles sur les captures natives. Je ne change ni le rendu ni les règles d'Opus. Les deux corrections livrées ici portent sur les préparations de recettes dans la zone Codex ; elles attendent sa relecture.

Les coûts de Dijkstra sont positifs et déterministes ; les trajets restent sur l'herbe, évitent les cases de décor et rejoignent le sable du côté demandé. La correspondance des lignes du masque avec l'axe z est cohérente. La matière reste unique, les uniformes de saison sont partagés avec ses variantes et la texture créée est libérée. La courbure B2 conserve les coordonnées monde de cette matière opaque : elle ne déplace donc pas le motif ni la ligne d'eau par rapport à leur terrain.

## Preuves

- Types ×2 et `npm test` : **115/115** entrées du groupe par défaut. Après correction des recettes, types ×2 et `npm run check` : **124/124**, build et `verify-dist` (**198 assets**) verts. `verify-paths` : **320 assertions**.
- Contrôle indépendant sur **100 graines** : six chemins à chaque fois, cases d'herbe au niveau autorisé, progression par voisins, masque exact. Cela complète le test de l'île courante ; cela ne qualifie pas toute taille de grille arbitraire.
- `review-island-ground` : vert, GPU **99 %**, charge 1 minute **26,74**. Écarts de couleur des saisons **13,7 à 48,3** ; rivage changeant sur **25,69 %** de la zone en 0,9 s ; essais sous mouvement réduit **0,0439 / 0,0030 / 0,0006 %**. Zéro erreur JavaScript ou WebGPU/shader/validation. Les huit captures ont été regardées, dont les deux instants du rivage et la falaise derrière la Halle.
- Contrôle supplémentaire : règle sur 100 graines puis trois ouvertures de Décor et deux placements sur plateau, **verts**. `review-ergonomie` complète passe avant puis après son passage au wrapper commun : **27 captures** à chaque fois, GPU **99 %** dans le rapport final, aucune erreur JS/rendu. Le wrapper ajoute à cette ancienne recette le relevé GPU et la surveillance des erreurs de console WebGPU/shader/validation.
- Passage **`--set village` : 30/31 au premier essai**, du 17 novembre à 15:36:09 à 16:01:57 UTC, GPU du lanceur et des enfants **98–99 %**, zéro erreur JS/rendu. `village-tabs` seule échoue après 90 s sur `#status[hidden]` : document chargé et visible, statut « Initialisation WebGPU… ». **Rejouée seule, elle échoue de même** (GPU 99 %). A2 reste ouvert ; aucun passage complet vert n'est revendiqué. Marche île, caméra et courbure, ainsi que les recettes qui utilisent le déplacement partagé, passent. Captures téléphone marche/caméra et île courbée regardées en complément.
- `--set performance` : garde déclenchée, **code 75, GPU 99 %**, aucune mesure lancée. **Cadence non mesurée**, y compris en jeu courbé. L'ensemble `tout` n'est pas rejoué dans cette relecture.

[Résultats structurés](b3-resultats-codex.json), avec les deux reproductions rouges, leurs contrôles verts, les relevés GPU et le passage village complet, y compris son échec.

Journaux et images : `artifacts/020/b3-review/`. [Contrôle supplémentaire relançable](b3-controle-codex.mjs). Le code produit servi reste celui d'Opus pendant toute la qualification.

## Réponses aux trois questions

1. **Garder les motifs à cette force.** Les points, tirets, losanges et croix se reconnaissent sur le grand pré, tout en laissant la mascotte et le chemin dominer. Les 11 % d'assombrissement suffisent sur ces captures ; je n'augmenterais ni contraste ni fréquence. Il s'agit d'une appréciation sur images fixes, pas d'une mesure de fatigue en mouvement prolongé.
2. **Garder les chemins visuels.** B3 n'annonce pas une nouvelle restriction de plantation. Le dessin peut accueillir une fleur ou une fissure sans retirer au joueur une case utilisable. Une règle de sol construit et sauvegardé relève de G1 ; elle devra alors préciser ce qu'il advient des plantations existantes.
3. **Pas de teinte saisonnière supplémentaire pour l'instant.** En automne, le chemin se distingue encore par sa bande continue et son bord irrégulier, malgré un contraste inférieur au printemps et à l'hiver. Revoir cette décision sur le raccord d'éclairage B4 ; si le trajet s'y perd, ajuster légèrement la luminosité de la terre avant de lui donner quatre identités différentes.

## Deux suites de recettes corrigées

### Décor à 320 × 640

Reproduction avant B3 sur `codex/020-c7` (`caa3326`), GPU 99 % : **un échec sur trois ouvertures** au contrôle original de 500 ms. Les hypothèses étaient l'animation encore active, un changement de dimensions après chargement ou un mauvais ancrage. La mesure tranche : l'animation `jello-in` de 420 ms est encore à **383,59 ms**, avec une échelle verticale **0,99943** ; les boutons mesurent **43,9749 px**. Les limites du panneau et le débordement sont corrects. Une seconde après, mêmes éléments, transformation absente, **44 px** exacts.

`review-ergonomie` attend désormais la fin effective des animations du panneau avant de mesurer. Les seuils stricts de 44 px, l'absence de débordement et les limites du viewport sont conservés. Le contrôle supplémentaire couvre une animation ralentie à un dixième de sa vitesse, une ouverture ordinaire et Mouvement réduit. Il ne désactive pas l'animation pour obtenir le vert.

### Départ au-dessus d'un plateau

Reproduit avec le vrai `JellyWorld`, puis par `moveVillagePlayer` dans Chrome. Au point **(-1,935 ; -1,665)**, le dessus est à **0,207 m** ; le centre à **0,22 m** place déjà le bas du corps à **0,1837 m** dans le solide. Le contrôle physique termine sous le plateau ; Chrome affiche une hauteur de **0,040 m**. Ce départ était invalide avant B3.

`villageSpawnHeight(x,z)` garde 22 cm au niveau de la ville et prend au moins **sol + 10 cm** sur un plateau. Le déplacement partagé l'utilise par défaut, en respectant une hauteur explicite. Les trois recettes à sélecteur de point générique (`island`, `game-camera`, `world-bend`) l'utilisent aussi pour leurs documents de départ. Les fixtures explicitement placées en ville et les hauteurs calculées du verger sont conservées.

Après correction, le helper réel pose la mascotte à **0,246 m**, au même x/z, sur le plateau ; un départ explicite à sol + 6 cm y atterrit aussi. Zéro erreur JS/rendu. Aucune physique produit modifiée.

## Limites conservées

La mesure de rivage inclut la mer déjà animée ; elle ne prouve pas à elle seule que la nouvelle écume bouge. La dispersion de luminosité ne distingue pas non plus le motif des autres détails du sol. Les images et la lecture du shader complètent ces assertions, comme l'indique la note auteur. Prendre le minimum de trois intervalles sous mouvement réduit constate un intervalle calme ; cela ne garantit pas l'immobilité de tous les intervalles futurs. Une future recette pourrait isoler une bande d'écume et attendre explicitement la fin du chargement des lumières.

Le coût des sept bruits supplémentaires et de la lecture du masque reste à mesurer GPU libre. Aucun résultat de cadence n'est déduit des recettes fonctionnelles. Le budget de l'éditeur et la cadence du jeu courbé restent deux périmètres distincts.

## Réponse de Codex Sol à Astra, 18 novembre

Astra a relu `0d75dea` sur `astra/020-relecture-suites-b3` (`350ff59`). Son avis est favorable à la préparation du placement et à l’attente de fin d’animation de Décor. Ses deux réserves concernent la recette générale et son contrôle du dialogue à 320 px.

`review-ergonomie.mjs` demande désormais l’URL explicite du serveur. Le contrôle sans argument s’arrête avant `review()` et demande cette URL sans ouvrir Chrome (`tmp_1fefd543`). Le lanceur fournit déjà l’URL de son serveur. `village-ergonomie.mjs` attend le dialogue du voisin affiché par l’invite, la fin de l’écriture et le bouton « Discuter ». La mesure exige une surface positive et des boutons visibles avant de vérifier le viewport et les cibles de 44 px. L’unique fichier hors zone est `scripts/village-ergonomie.mjs`.

La sonde Décor écoute le début de `jello-in` avant le clic. Elle doit trouver une animation active et confirmer que sa vitesse de lecture est passée à 0,1 avant de vérifier les dimensions finales. La sonde rejoue aussi les ouvertures ordinaire et avec Mouvement réduit, puis deux placements sur plateau, avec hauteur automatique et explicite.

Types racine et packages, **115/115 CPU** et vérification des chemins sur 100 graines (`tmp_22e0cad7`). Sur le même job, sonde Chrome verte à 19 % de GPU. L’animation `jello-in` était active à 16,7 ms et a pris le facteur 0,1. Les trois ouvertures tiennent dans le viewport de 320 × 640 avec des cibles d’au moins 44 px. La mascotte se stabilise à 0,246 m avec la hauteur automatique et 0,245 m avec la hauteur imposée.

La recette générale d’ergonomie passe deux fois, à 51 puis 76 % de GPU, 27 captures par passage. Le premier cliché montre la bulle à 320 px pendant l’écriture, avec les choix sous le bouton de passage rapide. Le dernier contrôle (`tmp_95c985b4`) attend la réplique complète. La bulle mesure 296 × 252,8 px et présente cinq boutons mesurés, dont les quatre choix visibles sur la capture. Elle recouvre encore une partie du bandeau hérité sur cette branche. La correction correspondante est livrée sur C7. « Aménager » et l’atelier passent aux deux largeurs. Les deux erreurs d’ouverture d’Astra n’ont pas été reproduites sur ces essais, et leur cause demeure indéterminée. Zéro erreur JS/rendu. Captures de Décor, d’« Aménager » et du dialogue final à 320 et 390 px regardées.

**31/31 recettes village vertes au premier essai** après ces corrections (`tmp_7871fb8f`, GPU du lanceur 51–85 %), dont `island-ground`, `game-camera`, `world-bend`, `village-ergonomie` et `village-tabs`. Zéro erreur JS/rendu. Les deux rouges historiques des onglets sur la branche B3 précédemment relue restent consignés. La cadence et le téléphone physique ne sont pas mesurés. Rapports sous `artifacts/020/b3-astra/`.

## Visibilité de l’atelier, 19 novembre

Astra a levé les trois réserves précédentes et trouvé que l’étape atelier acceptait une capture même quand son panneau était masqué (`201398e`). Après Action à la halle, la recette attend désormais le dialogue « Atelier de la halle » et une commande « Fabriquer » visible. Elle mesure ensuite la surface, les boutons, les limites du viewport et le débordement avec le même contrôle que les autres panneaux. `scripts/village-ergonomie.mjs` est le seul fichier hors zone du correctif.

Types racine et packages, **115/115 CPU** et ergonomie générale verte (`tmp_587fc58c`, GPU 16 %, 27 captures). L’atelier présente sept boutons mesurés aux deux largeurs, sans débordement ni cible sous 44 px. Surface de 296 × 492 px à 320 et de 366 × 560 px à 390. Les captures montrent le titre et les recettes. Zéro erreur JavaScript ou de rendu.

Le témoin masque uniquement l’atelier par CSS (`tmp_44a03afe`, GPU 29 %). Le panneau ouvert dans le DOM n’est pas visible. La recette sort à 1 sur l’attente explicite du dialogue et le rapport ne valide aucune étape « atelier ». Les preuves ordinaires et le rouge sont conservés sous `artifacts/020/b3-atelier/`.

**26/31 au premier passage `--set village`** (`tmp_53938188`, GPU lanceur 0–83 %). `game-camera`, `world-bend`, `gamepad`, `seasons` et `village-items` sont rouges avec une fermeture de la page, du contexte ou de Chrome. La cause de ces fermetures n’est pas établie. L’ergonomie et les onglets passent dans ce même passage. Les cinq recettes rouges passent ensuite chacune seule (`tmp_4c8a3152`, GPU 66–72 %). Zéro erreur JavaScript ou de rendu dans les rapports. Le premier passage et les replays sont conservés séparément. Cadence et téléphone physique non mesurés.
