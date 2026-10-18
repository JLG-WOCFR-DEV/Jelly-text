# 013 — La mini-ville en sucre

18 octobre 2026. Demande du propriétaire, d'après sa planche de référence. Une mini-ville en sucre :
- un socle crème, une rivière rose en S, deux ponts en réglisse ;
- une place avec une fontaine et des bancs ;
- une douzaine de maisons à toits en chocolat ou en fondant rose, une boulangerie, une pâtisserie, un salon de thé, une halle et une tour de l'horloge ;
- des arbres en barbe à papa, des poteaux en sucre d'orge, des bonbons, des barrières.

Deux exigences s'ajoutent :
- une **lumière d'aspect GI / ray tracing, sans coût notable** à l'exécution ;
- **une statue en subsurface scattering lumineux** sur la fontaine.

Ce plan prolonge le [diorama Rivière rose](../docs/verification/riviere-rose-2026-10-18/README.md) : même chaîne Blender → GLB et dimensions partagées avec la physique.

## Principes techniques

**Lumière d'aspect GI, à coût quasi nul.** Elle repose sur trois étages, tous cuits ou approchés :

1. **Lightmap cuite dans Cycles pour tout le décor statique.**
   - Le script Blender déplie chaque bâtiment (UV de lightmap, Smart UV Project, second canal UV).
   - Il cuit l'éclairage indirect et l'occlusion ambiante dans **un atlas 2048² WebP** (cible ≤ 1,5 Mo), sous un ciel et un soleil qui reproduisent la lumière clé de l'app.
   - À l'exécution, le matériau du décor multiplie sa couleur par la lightmap. Le soleil direct et ses ombres restent en temps réel pour ce qui bouge.
   - Coût : un échantillonnage de texture par pixel.
2. **Sondes d'irradiance pour les gelées.**
   - Une grille 4 × 3 de sondes en harmoniques sphériques (L2) est cuite hors ligne avec la lightmap, dans un JSON de quelques Ko.
   - Le matériau des gelées interpole la sonde la plus proche : une gelée sous l'auvent rose prend la teinte rose, une gelée près du chocolat s'assombrit.
   - Coût : 9 coefficients par corps et par image, sur le CPU.
3. **Occlusion de contact en espace écran (GTAO de Three.js, demi-résolution)**, en qualité Élevé seulement. Les ombres de contact existantes restent actives aux autres qualités.

**Statue lumineuse en subsurface scattering.**
- La mascotte est sculptée en sucre d'orge translucide sur la fontaine.
- L'**épaisseur locale** est cuite dans Blender, par occlusion des normales inversées, et stockée en couleur de sommet.
- Un shader TSL ajoute :
  - un terme de transmission dos-lumière, en `pow(saturate(dot(V, -(L + N·d))), p)` modulé par `1 − épaisseur` ;
  - une diffusion « wrap » ;
  - une lueur interne qui pulse très lentement (figée en mouvement réduit).
- Les parties fines (oreilles, bord du visage) laissent passer une lumière chaude ; le cœur reste dense.
- Coût : une poignée d'instructions, aucune passe de rendu.

**Budgets.**
- Moins de 120 000 polygones pour la ville.
- Au plus 12 meshes par matériau après fusion.
- 1 atlas de lightmap.
- p95 ≤ 20 ms sur le desktop de référence avec 4 mascottes.
- Qualité Éco : sans GTAO et sans le verre flouté (lot 4 du plan 012).

## Répartition

**Règle** : Claude fait le plus dur ; Codex fait le reste, sur ce plan.

| # | Travail | Qui |
| --- | --- | --- |
| C1 | Chaîne de cuisson Cycles : UV de lightmap, atlas WebP, sondes SH L2, matériau de décor « lightmap × albédo + soleil direct », interpolation des sondes pour les gelées | Claude |
| C2 | Statue en SSS lumineux : épaisseur cuite, shader TSL, fontaine (bassin rond, jet rose en particules instanciées, eau qui coule sur la statue) | Claude |
| C3 | Plan de la ville et physique. Rivière en S en segments, avec un courant qui suit le lit. Deux ponts. Bassin de la fontaine avec une baignade peu profonde. Maisons en blocs sautables : on grimpe sur les toits plats, et les toits pentus sont des rampes. Rues, barrières. Le tout dans un `town-layout.ts` partagé | Claude |
| X1 | Kit de maisons en script Blender selon une fiche de cotes. Murs crème, deux toits (tablette de chocolat, fondant rose), portes en arc, fenêtres, cheminées en sucre d'orge, auvents rayés | Codex |
| X2 | Bâtiments signatures : boulangerie (croissants en vitrine), pâtisserie (gâteau-cerise sur le toit), salon de thé (tasse géante), halle, tour de l'horloge (dôme rose, cerise) | Codex |
| X3 | Petits objets : bancs, barrières blanches, bonbons, lampadaires, poteaux, et leur placement depuis `town-layout.ts` | Codex |
| X4 | Scène « Mini-ville », défis de la ville (« Monter sur la tour de l'horloge », « Traverser les deux ponts », « Se baigner dans la fontaine »), indices | Codex |
| X5 | Recettes, captures, réglages de performance mesurés, documentation | Codex |

**Ordre** : C3 (plan et physique), puis X1–X3 (modèles), puis C1 (cuisson sur le décor final), puis C2 (statue), puis X4–X5.

Codex attend C3 avant de modéliser, car les cotes viennent de `town-layout.ts`. Claude attend les modèles pour cuire la lumière.

## Critères de réussite

- Une capture trois quarts de la ville ressemble à la planche : volumes, couleurs, lumière douce avec des ombres colorées.
- Une mascotte traverse la ville : rues, ponts, rivière qui l'emporte, toits plats, fontaine où elle patauge sous la statue lumineuse.
- La statue montre une transmission visible à contre-jour (oreilles orangées), et un cœur plus dense.
- Les budgets sont tenus, `npm run check` est vert, et les recettes existantes repassent.

## Décisions à confirmer par le propriétaire

- La ville **remplace-t-elle** la Rivière rose ou s'ajoute-t-elle comme un décor de plus ? Proposition : elle s'ajoute (« Mini-ville »), et la Rivière rose reste une petite scène.
- La statue représente-t-elle **le fantôme** (le personnage par défaut) ?

## État (18 octobre 2026)

| # | État | Recette |
| --- | --- | --- |
| C3 — Plan et physique | **Fait** (Claude), avec une maquette Blender générée depuis le plan | [mini-ville-2026-10-18](../docs/verification/mini-ville-2026-10-18/README.md) |
| C2 — Statue en SSS et fontaine | **Fait** (Claude) | même recette |
| X1–X5 — Passe artistique, objets, scène, défis, recettes | **Fait** (Codex, [plan 014](014-codex-mini-ville.md)) ; déblocages X2 et X4 en cours (plan 015) | [014-x5-recette](../docs/verification/014-x5-recette/README.md) |
| C1 — Lumière cuite façon GI | **Fait** (Claude) : lightmap Cycles 2048², sondes SH L2 8 × 6 pour les gelées ; GTAO écarté (voir recette) | [lumiere-cuite-2026-10-18](../docs/verification/lumiere-cuite-2026-10-18/README.md) |

Décisions du propriétaire : la ville **s'ajoute** comme décor ; la statue représente **le fantôme**.
