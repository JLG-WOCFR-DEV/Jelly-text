# Salon — adéquation au design existant

2 octobre 2026. Handoff documentaire Impeccable après implémentation.

## Disposition

Le salon est une extension du décor 3D de Jelly Text. La demande « changer la surface par défaut et faire une sorte de salon » ajoute un contexte domestique miniature à la matière en gelée. Elle ne redéfinit pas le système du chrome.

`DESIGN.md` et `.impeccable/design.json` sont **préservés**, dans leur état présent à l'ouverture de ce handoff. Aucun token global, composant UI ou récit de système n'est ajouté. Ce rapport est la seule écriture du handoff documentaire. Il applique la lecture du système existant prévue par `impeccable/reference/document.md`, avec le périmètre de préservation explicitement fourni pour cette extension.

`PRODUCT.md` est absent à la racine. Aucun contexte produit manquant n'a été inventé. La contrainte durable « The material is the product; chrome stays out of the way » est établie par les instructions du projet et `DESIGN.md`, puis corroborée par le produit décrit dans `README.md`.

## Extension livrée

Le décor est construit en géométrie Blender : canapé sauge arrondi, coussins lin et terre cuite, murs ouverts, fenêtre avec encadrement et rideaux, plante en pot, lampe en laiton avec abat-jour lin, table d'appoint et cadre abstrait. Le parquet et le tapis sont calculés dans le matériau du sol. Le tapis partage le plan de contact du sol ; il ne crée pas de relief susceptible de gêner un geste.

L'asset réel est conservé dans `assets/salon/salon.blend`, reproductible avec `scripts/build-salon.py`, et livré au runtime via `src/assets/salon.glb`. Lecture directe du conteneur GLB : **396 824 octets, 13 maillages, 13 956 triangles, 13 matériaux, aucune image et aucune texture raster**. Les maillages sont regroupés par matériau. Il n'y a pas de comp de référence ni de raster créatif produit : la direction et la réalisation sont portées par le code et la 3D.

Le nouveau document utilise `floor: "salon"`. Une composition ancienne sans champ `floor` conserve le repli `wood` ; les sols Bois, Céramique et Minéral restent disponibles. Le réglage existant devient « Sol et décor » et propose « Salon · parquet et tapis » dans le même contrôle de sélection.

## Comparaison au système existant

| Contrainte du système | Preuve du salon | Appréciation |
| --- | --- | --- |
| La matière est le produit ; la scène prime sur le chrome. | Gelées bleue et rouge au premier plan du tapis dans les captures finales. Mobilier mat et désaturé ; reflets et visage restent sur les gelées. | Cohérent. Le canapé occupe une grande surface du cadre, mais son faible contraste en fait le contexte de la scène. |
| Chrome clair, vert discret, typographie système. | Captures desktop/mobile ; ajout d'une option au contrôle de sol dans `src/ui/light-panel.ts`. | L'extension réutilise le chrome actuellement implémenté et son vocabulaire français. Aucune nouvelle famille de composants. |
| Les matériaux de scène restent éditables ; la palette du chrome ne contraint pas tous les objets. | Sauge, lin, chêne et terre cuite dans `scripts/build-salon.py` ; parquet/tapis dans `src/graphics/table.ts`. | Les couleurs domestiques appartiennent au décor, sans devenir des tokens UI. |
| Profondeur, brillance et transmission appartiennent aux objets de scène. | Décor mat ; environnement chaud conditionnel et ombres de contact ; gelées réfléchissantes et transmissives. | Cohérent avec le partage des rôles établi par `DESIGN.md`. |
| Les objets restent libres pour Déplacer/Malaxer. | `SalonDecor` est extérieur à la collection des gelées sélectionnables ; meubles à l'arrière, espace libre au centre et devant ; tapis sur le plan de contact. | Le décor laisse un premier plan exploitable. Le handoff documentaire ne déduit pas une validation des gestes des seules captures. |
| Le mobile réserve l'espace du chrome. | Capture mobile finale de 390 × 844 ; rail en haut et gelées toutes deux visibles dans la zone centrale. | Le décor accepte le recadrage : canapé et plante sont partiellement coupés, sans couper les gelées. |

La lampe, la table d'appoint et la fenêtre sont prouvées par la géométrie de construction. Les captures finales ne montrent pas tout le décor à la fois : le cadrage choisi privilégie les gelées. Le sol et le mobilier ne sont pas ajoutés à la passe de caustiques réservée aux gelées. Les ombres de contact soutiennent la lecture du contact au sol sans introduire une nouvelle surface interactive.

## Preuves consultées

- **Autorité visuelle :** `DESIGN.md`, `.impeccable/design.json`, instructions du projet ; `PRODUCT.md` recherché mais absent.
- **Méthode du handoff :** `/Users/legoussejerome/.agents/skills/impeccable/SKILL.md` et `/Users/legoussejerome/.agents/skills/impeccable/reference/document.md`.
- **Contexte actuel et historique du chrome :** `README.md`, `.ui-craft/brief.md`, `.ui-craft/tokens.md`, `src/style.css` et diff déjà présent de `DESIGN.md`.
- **Construction et intégration 3D :** `scripts/build-salon.py`, existence et taille de `assets/salon/salon.blend`, lecture directe de `src/assets/salon.glb`, `src/graphics/salon.ts`, `src/graphics/table.ts`, `src/graphics/environment.ts`, `src/graphics/contact-shadows.ts`.
- **Configuration et cadrage :** `src/app/types.ts`, `src/app/scene.ts`, `src/runtime.ts`, `src/ui/light-panel.ts`.
- **Preuve visuelle finale :** [desktop.png](desktop.png), 1224 × 1228, et [mobile.png](mobile.png), 390 × 844, ouverts et inspectés ensemble.
- **Comparaison intermédiaire :** [desktop-before.png](desktop-before.png) et [mobile-before.png](mobile-before.png). Ces captures contiennent déjà le salon ; elles ne constituent pas un état du produit antérieur à l'ajout du décor. Elles montrent un cadrage précédent, avec le même chrome apparent. La position horizontale du rail mobile diffère par défilement.
- **Vérification du drift de mouvement :** `src/graphics/expression.ts`, fonction `blinkWeight`.

## Drift préexistant signalé

Ces écarts sont documentaires et antérieurs au handoff du salon. Ils ne sont pas réparés ici.

1. **Palette du chrome.** `DESIGN.md` décrit papier `#e8d9c4`, encre `#2a2218`, secondaire `#675746`, surface `#faf7f0` et sélection `#e6eccc`. La racine CSS et `.ui-craft/tokens.md` du rafraîchissement du 26 septembre établissent papier `#f3f1eb`, encre `#252a24`, secondaire `#62675d`, surface `#fffefb` et sélection `#edf1e5`. L'accent `#33452c` reste commun. Les snippets du sidecar représentent encore la palette documentée plus ancienne.
2. **Chrome et dimensions.** Les documents de système décrivent une petite barre centrée, des boutons de 40 px et le passage à 36 × 44 px sous 600 px, ainsi qu'un popover de création de 320 px à rayon 14 px. Les overrides « Studio refresh » de `src/style.css` établissent un rail étendu entre les marges latérales, des cibles de 44 px à rayon 10 px, un rail mobile défilant sous 800 px et un popover de 350 px à rayon 18 px. Les captures finales correspondent à cette implémentation actuelle.
3. **Transitions du chrome.** `DESIGN.md` et le sidecar annoncent un changement immédiat. Le CSS du rafraîchissement ajoute des transitions de couleur, bordure et fond de 140 ms ; le mouvement réduit les désactive.
4. **Clignement de la mascotte.** Le sidecar conserve un cycle de 4,6 s et un clignement de 0,22 s. `DESIGN.md` et `blinkWeight` décrivent déjà 4,7 s avec fermeture de 75 ms, arrêt de 40 ms et réouverture de 155 ms. `DESIGN.md` contenait également des ajouts de description de la mascotte et de ses commandes avant ce handoff ; ils ont été conservés.

## Limites et conservation

Ce rapport vérifie l'adéquation visuelle et la provenance des artefacts par lecture et inspection de fichiers. Aucun serveur, build ou test n'a été exécuté pendant le handoff. Il ne certifie pas le coût GPU, la physique, les gestes, le clavier ou l'accessibilité complète. Les captures correspondent à la scène Duo et au cadrage fourni ; elles ne prouvent pas tous les angles de caméra ni tous les sols.

Empreintes SHA-256 relevées pour la conservation des fichiers du système :

- `DESIGN.md` : `bcf17acfe714edf75385ed7332d540e4aac3c56b161a5e2c033d9a6b6c876208`.
- `.impeccable/design.json` : `bc7128d6d4fb2414833b5ff9c614d7041d18f77c0040e61c6d675a9ea17dd71c`.
