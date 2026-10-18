# 014 — Mini-ville : passe artistique, objets et jeu, confiés à Codex

18 octobre 2026. Ce plan exécute les lots X1–X5 du [plan 013](013-mini-ville.md). Claude a livré la partie la plus dure ([recette](../docs/verification/mini-ville-2026-10-18/README.md)) :
- le plan partagé `src/physics/town-layout.ts` et toute la physique (rivière en S, ponts, toits où l'on marche, tour à escalader, halle, fontaine) ;
- une maquette Blender lisible générée depuis ce plan ;
- la statue du fantôme en SSS lumineux et la fontaine.

Codex rend la ville **belle et vivante**, sans toucher à la physique. Claude cuira ensuite la lumière (C1) sur ces modèles définitifs.

Référence visuelle : la planche du propriétaire. On y voit des toits en tablette de chocolat aux carrés en relief, des toits en fondant rose festonnés, des portes en arc, des fenêtres à petits bois, des auvents rayés, des barrières blanches et des lampadaires. Rendu actuel : `docs/verification/mini-ville-2026-10-18/01-mini-ville.jpg` et `blender-*.png`.

## Règles

1. **À lire d'abord** : `AGENTS.md`, `DESIGN.md`, ce plan, le plan 013, la recette du 18 octobre, `scripts/candy_kit.py` et `scripts/build-town.py`.
2. **Les dimensions sont la loi.** Ne jamais modifier une position, une taille, une hauteur de mur, une pente de toit ou un rayon de `town-layout.ts`, sauf si un lot le demande. Ces valeurs portent la physique, vérifiée par `verify-town` (54 assertions). La géométrie peut **dépasser** légèrement (débords de toit, moulures, auvents), mais une surface marchable doit rester **à ±2 mm** de la physique : dessus de mur, pans de toit, berges, tablier.
3. **Lecture seule** : `src/physics/*`, `src/sdf/*`, `src/engines/*`, `src/input.ts`, `src/app/controller.ts`, `src/app/scene.ts`, `src/app/types.ts`, `src/graphics/town-land.ts` (statue et eaux), `src/graphics/candy-land.ts`. Si un lot semble exiger d'y toucher, **s'arrêter** et le noter dans la recette.
4. **Blender en ligne de commande**, à travers Portly :

   ```sh
   node --experimental-strip-types scripts/export-town-layout.mjs
   job_id="$(portly temp '/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/build-town.py -- --previews' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
   portly wait "$job_id"
   ```

   Le serveur MCP « blender » est aussi déclaré pour Codex (`codex mcp list`), utile pour inspecter une scène ouverte. Mais la source de vérité reste **le script** : tout doit se régénérer depuis `build-town.py`, sans édition manuelle du `.blend`.
5. **Autocritique par le rendu.** À chaque lot, `--previews` rend les vues trois quarts, dessus et place. Regarder ces images et corriger avant de passer au lot suivant : chevauchements, objets qui flottent, couleurs ternes, détails illisibles à la distance de jeu.
6. **Budgets** : ≤ 120 000 polygones sources ; ≤ 16 meshes après `join_by_material` ; GLB ≤ 2,5 Mo après le lot X0 ; p95 ≤ 20 ms (`review-ville.mjs`, champ `perf`).
7. **Actifs** : tout est procédural. BlenderKit est installé, mais **seuls des actifs CC0** peuvent entrer dans le dépôt ; à citer dans `THIRD_PARTY.md`. Aucune texture lourde : les détails sont dans la géométrie, comme aujourd'hui.
8. **Un lot, un commit** (message en français, style du dépôt, ligne d'attribution). **Pas de push.** Portly pour toute commande. `npm run check` vert. Recette Chrome avec captures. Un `README` par lot dans `docs/verification/`. Ligne d'état mise à jour en bas de ce plan.

---

## Lot X0 — Compresser les modèles (Draco)

- Dans `build-town.py` et `build-candy.py`, exporter avec `export_draco_mesh_compression_enable=True` (niveau 6, positions sur 14 bits, normales sur 10 bits).
- Copier les décodeurs Draco de Three.js (`node_modules/three/examples/jsm/libs/draco/gltf/`) dans `public/draco/`, avec un script `scripts/copy-draco.mjs` lancé par `npm run build` et vérifié par `verify-dist.mjs`. Aucun CDN : la démo doit marcher hors ligne.
- Dans `src/graphics/salon.ts` (autorisé pour ce lot), donner à `loadSalon` un `DRACOLoader` réglé sur `./draco/` ; le salon actuel, non compressé, doit toujours se charger.
- **Acceptation** : `town.glb` ≤ 2,5 Mo et `candy.glb` ≤ 1,2 Mo ; les trois décors se chargent dans `review-ville`, `review-riviere` et `review-salon-basin` ; écart visuel nul à l'œil sur les captures.

## Lot X1 — Kit de maisons

Toutes les maisons passent par une fonction `house(pal, b)` dans `candy_kit.py`. Les cotes viennent de `b` et de `L["roofRise"]`.

- **Murs** : crème, avec une plinthe glacée et des **angles arrondis de 4 mm**, plus une ligne de glaçage (cordon blanc de 3 mm de rayon) au ras des avant-toits.
- **Toit chocolat** : une tablette, avec des carrés en relief de 2,2 cm, un sillon de 2 mm et une épaisseur de 9 mm. Le dessus des carrés doit rester à ±2 mm du plan des rampes physiques.
- **Toit fondant** : rose, avec des **festons** au bord (demi-disques de 1 cm), une légère épaisseur bombée et un faîtage arrondi.
- **Porte** : en arc (rectangle surmonté d'un demi-cylindre), en chocolat, avec une poignée dorée (caramel) ; un perron de deux marches crème.
- **Fenêtres** : arc ou carré selon le bâtiment, petits bois en croix, appui glacé ; 2 en façade, 1 sur chaque pignon.
- **Cheminée** : en sucre d'orge, plus large (r 9 mm), avec une coiffe rouge.
- **Variantes** : 3 dispositions de façade, choisies de façon déterministe par l'`id`. Aucune aléa : on prend un hachage de l'id.
- **Acceptation** : une capture rapprochée de trois maisons (une par variante) ; le dessus des carrés de chocolat reste à ±2 mm des rampes, vérifié par un script Python lancé dans Blender qui compare les hauteurs sur une grille de 9 points par pan. Il est ajouté à `scripts/` et exécuté dans la recette.

## Lot X2 — Bâtiments signatures

- **Boulangerie** : vitrine bombée avec croissants, baguettes et pains (toriques ou étirés, couleur pâtisserie), enseigne en forme de croissant au-dessus de la porte.
- **Pâtisserie** : vitrine avec trois gâteaux (étages, cerise), et sur le toit un grand gâteau à la cerise **deux fois plus haut** que l'actuel.
- **Salon de thé** : tasse et soucoupe agrandies de 40 %, vapeur figée en trois boucles de sucre blanc ; une théière dans la vitrine.
- **Halle** : toit en fondant à festons sur ses quatre côtés, comptoir en réglisse, trois paniers de bonbons dessus.
- **Tour de l'horloge** : corniche en deux étages, cadran en relief (12 graduations, aiguilles en réglisse), fenêtres en arc, dôme rose à côtes (8 nervures), cerise brillante avec sa queue.
- **Acceptation** : une capture rapprochée par bâtiment ; aucune pièce ne déborde de plus de 2 cm de l'emprise physique, sauf auvents et enseignes, qui restent au-dessus de 6 cm du sol pour ne pas gêner la marche.

## Lot X3 — Petits objets et vie de la ville

- **Barrières blanches** (piquets et lisses en sucre) autour de 5 jardins, définies dans un nouveau champ `fences` de `town-layout.ts`. **C'est le seul ajout autorisé à ce fichier**, avec les champs `lamps` et `baskets`. Les barrières reçoivent leurs solides dans `scene-solids.ts`, autorisé pour ce seul ajout et en suivant le modèle des bancs. Elles doivent laisser un passage de 7 cm au moins devant chaque porte : à vérifier par une assertion ajoutée à `verify-town`.
- **Lampadaires** (poteau en réglisse, globe en sucre crème) à 4 endroits de la place et des ponts.
- **Bonbons** : 3 variantes de forme (gélifié, berlingot, guimauve), réparties selon la couleur indiquée.
- **Ce qui doit rester** : les arbres (le kit existe ; ajouter une variante à 3 boules), les bancs et les poteaux.
- **Acceptation** : la vue trois quarts comparée à la planche du propriétaire ; `verify-town` reste vert, avec les nouvelles assertions de passage.

## Lot X4 — Scène et défis de la ville

- **Fichiers** : `src/services/challenges.ts` (autorisé pour ce lot), `src/ui/challenges-card.ts`, `src/runtime.ts` (seulement l'instantané transmis au tracker, comme pour les défis existants).
- **Trois défis**, valables dans la Mini-ville et pour la mascotte incarnée :
  - « Monter sur la tour de l'horloge » : appui sur le dessus de la tour (`town:tower`) ;
  - « Traverser les deux ponts » : être passé à sec sur le tablier de chacun des deux ponts dans la session ;
  - « Se baigner dans la fontaine » : 2 s cumulées à patauger dans le bassin rond.
- La carte des défis affiche une section « Mini-ville » et les compteurs suivent.
- **Indice** : la première fois dans la ville, « Monte sur un toit : avance contre une maison. », dans le style des indices existants (`src/services/coach.ts`, autorisé pour cet ajout).
- **Tests CPU** dans `verify-challenges.ts`, avec la vraie physique de la ville.
- **Recette** : les trois défis réussis au clavier, captures des toasts.

## Lot X5 — Recettes et performance

- Étendre `scripts/review-ville.mjs` : vue d'ensemble, gros plan de chaque bâtiment signature, promenade sur un toit, traversée des deux ponts, et **un contre-jour de la statue**. Pour le contre-jour, placer la caméra côté opposé à la lumière clé, par le cadrage de Studio ou en déplaçant la mascotte de l'autre côté de la statue avant de zoomer.
- Mesurer p95 et médiane avec 1 puis 4 mascottes dans la ville, et les consigner dans la recette.
- Mettre à jour le README (section Modifier le salon et les décors) et `docs/verification/mini-ville-…/README.md`.

## Ce que Codex ne fait pas

- La lumière cuite façon GI (C1), la statue et les eaux : ce sont des travaux de Claude.
- La physique, sauf les deux ajouts nommés : barrières et lampadaires.
- Aucun push, aucune publication.

## État

| Lot | État | Commit | Recette |
| --- | --- | --- | --- |
| X0 — Draco | Fait : modèles compressés, trois décors chargés, check vert | a82d574 | [X0](../docs/verification/014-x0-draco/README.md) |
| X1 — Maisons | Fait : trois variantes, 198 sondes ≤ 2 mm, recette Chrome et check verts | aad51dd | [X1](../docs/verification/014-x1-maisons/README.md) |
| X2 — Bâtiments signatures | Art livré ; collisions gâteau/tasse livrées (76 assertions, Chrome, check et cinq recettes verts). Dôme livré par Claude à partir de la proposition de Codex (50 appuis concentriques à 1 mm, reconnus comme dessus de tour ; 383 assertions ville, 1 742 défis ; p95 17,5 ms à 4 mascottes) | db2c2eb, art 243ad54, dôme (fusion 015) | [X2](../docs/verification/014-x2-signatures/README.md) |
| X3 — Petits objets | Bloqué : planche originale absente pour la comparaison ; objets, 72 assertions, Chrome et check validés | 5770804 | [X3](../docs/verification/014-x3-objets/README.md) |
| X4 — Scène et défis | Fait après autorisation : indice pendant Incarner, exception décor explicite (46 assertions), trois défis Chrome, check et cinq recettes verts | b923616, défis 8d1dc08 | [X4](../docs/verification/014-x4-defis/README.md) |
| X5 — Recettes et performance | Fait : 17 captures Chrome dont contre-jour, 1/4 mascottes à 17,1/18,6 ms, 198 sondes, check vert | ace59eb | [X5](../docs/verification/014-x5-recette/README.md) |

Bilan de la reprise 015 : [recette consolidée](../docs/verification/015-bilan/README.md), lot F (ce commit). Le blocage X3 de comparaison à la planche originale reste distinct ; seul le dôme demande une autorisation supplémentaire dans cette reprise.
