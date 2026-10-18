# Lumière cuite de la mini-ville (C1) — 18 octobre 2026

Plan [013](../../../plans/013-mini-ville.md), lot C1 (Claude). La ville reçoit une lumière d'aspect GI : occlusion du ciel, ombres douces sous les avant-toits et les auvents, rebonds colorés (rose près de la rivière, chaud sous le chocolat). Le coût à l'exécution est d'une lecture de texture par pixel du décor, plus six lectures par pixel de gelée. La lumière est calculée par Cycles, une seule fois.

## Ce qui est livré

- **`scripts/bake-town.py`** : la chaîne de cuisson, lancée après `build-town.py`. Environ 7 min sur le GPU Metal, en 2048 px avec 128 échantillons.
  - Dépliage d'UV de lightmap à densité égale, sur le second canal UV : 55 % de couverture, environ 5 texels par cm.
  - Deux passes de cuisson. La passe A cuit le ciel chaud, occulté par la ville, avec ses rebonds. La passe B ne cuit que le rebond du soleil, placé dans la direction de la lumière clé de l'app. Le soleil direct et ses ombres restent en temps réel : rien n'est compté deux fois.
  - Le sol crème et l'eau rose, présents seulement pour la cuisson, colorent les rebonds sans être exportés.
  - L'atlas est enregistré en WebP sRGB : `src/assets/town-lightmap.webp`, 0,95 Mo pour une cible de 1,5 Mo. Le GLB Draco est réexporté avec TEXCOORD_1 : 1,4 Mo pour un budget de 2,5 Mo.
  - **Sondes d'irradiance** : une grille de 8 × 6 panoramas Cycles projetés en harmoniques sphériques L2, plus une sonde de référence en plein ciel, dans `src/assets/town-probes.json` (30 Ko).
  - Chaque sonde se pose au-dessus du sucre et voit à travers la barbe à papa. Si elle tombe dans un volume, elle sort par le haut. Si elle reste murée, elle prend la moyenne de ses voisines (c'est le cas d'une seule sonde, en 0,5).
  - Un autotest d'orientation, avec un émetteur rouge sur +X, protège la projection.
- **`src/graphics/town-land.ts`** : la lightmap est appliquée au modèle avec un gain de 2,2 (`LIGHTMAP_GAIN`). L'environnement descend à 0,18 sur le décor cuit, pour ne garder que les reflets. Les sondes sont chargées à la demande, par un `import()` du JSON.
- **`src/graphics/irradiance-probes.ts`** : les sondes SH sont converties en « cube ambiant », six textures 8 × 6 en demi-flottants. Le filtrage bilinéaire du GPU interpole entre les sondes. La teinte vaut 1 hors de la ville et dans les autres décors.
- **`src/graphics/jelly-material.ts`** : les reflets des gelées et la lueur du bas de la mascotte, qui représente le rebond du sol, prennent la teinte locale. La mascotte isolée passe désormais par `syncJellyEnvironment`, avec la même intensité qu'avant.
- **`scripts/verify-town-bake.mjs`**, dans `npm test`, vérifie que :
  - les 14 meshes portent TEXCOORD_1 ;
  - l'atlas respecte son budget ;
  - la grille couvre le socle actuel ;
  - aucune sonde n'est murée ;
  - la rivière rosit le rebond venu du bas (rapport rouge/vert de 3,4).

  **Si `build-town.py` est relancé, ce test échoue tant que la cuisson n'est pas refaite.** C'est voulu.

## Vérifié

- `npm run check` est vert, et `review-ville`, `review-riviere` et `review-salon-basin` aussi.
- Avant et après : `avant-01-mini-ville.jpg` puis `01-mini-ville.jpg`, `avant-variante-house-1.jpg` puis `variante-house-1.jpg`. On voit le dégradé sous l'avant-toit, le mur réchauffé par le rebond et l'occlusion sous l'auvent de la boulangerie (`signature-bakery.jpg`).
- Atlas : `atlas-lightmap.jpg`. Les aplats noirs sont les faces cachées contre le sol.
- Sondes : `sondes-reflets-reels.png` montre la teinte réelle, subtile car la gelée est surtout transmissive et voit déjà la ville cuite derrière elle. `sondes-reflets-forces.png` montre la même vue avec une teinte forcée × 4 rouge : la preuve que le branchement agit.
- Performance (`review.json`) : p95 de 18,4 ms et médiane de 16,7 ms dans la vue de la ville. Dans les mesures dédiées, p95 de 18,0 ms avec une mascotte et de 17,9 ms avec quatre, contre 17,1 et 18,6 ms avant la cuisson. Le budget est de 20 ms.

## Écarts au plan, et pourquoi

- **Grille de 8 × 6 au lieu de 4 × 3** : le coût d'exécution est le même (une texture), et elle saisit les ruelles et les abords de la rivière.
- **Pas d'atlas d'AO séparé** : la passe du ciel contient déjà l'occlusion. Une seconde texture doublerait le poids sans rien apporter de visible.
- **Pas de GTAO en qualité Élevé.** La lightmap couvre l'occlusion du décor, et les ombres de contact existantes couvrent les mascottes. Un GTAO calculé sur la profondeur opaque assombrirait les gelées transparentes et l'eau, et coûterait 1 à 2 ms d'un budget déjà à 18 ms sur 20.

## Limites

- La cuisson correspond au préréglage de lumière « doux ». Avec les préréglages contre-jour ou latéral, le soleil temps réel tourne mais les rebonds cuits ne suivent pas.
- Les sondes ignorent la hauteur : une gelée sur un toit et une gelée dans la rue au même endroit reçoivent la même teinte.
- Mesures sur ce Mac uniquement, sans téléphone.
