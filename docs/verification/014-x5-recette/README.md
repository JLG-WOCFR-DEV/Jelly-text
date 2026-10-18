# X5 — Recette finale et performance — 18 octobre 2026

`review-ville.mjs` visite la Mini-ville finale dans Chrome réel avec WebGPU : ensemble, cinq bâtiments signatures, promenade jusqu’au faîte d’une maison, deux tabliers traversés à sec dans une seule session, baignade et statue en contre-jour. Les cinq signatures et les trois variantes de maison sont cadrées par un fichier de composition normal, validé puis importé via Studio. Il contient le décor et une caméra explicite, sans personnage qui masque les détails ; aucun réglage interne du moteur ou du shader n’est injecté.

## Refaire

Le serveur de ce worktree est `http://127.0.0.1:5281/`. Toutes les commandes bornées passent par `portly temp '<commande>' --path /Volumes/Dev/Code/Jelly-text-codex-014 --timeout 30m`, puis `portly wait` :

```sh
node scripts/review-ville.mjs http://127.0.0.1:5281/ docs/verification/014-x5-recette
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town.py -- --previews --cpu-previews --view trois-quarts,dessus,place --out docs/verification/014-x5-recette
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup assets/town/town.blend --python-exit-code 1 --python scripts/verify-town-roofs.py
npm run check
```

## Protocole de performance

Même décor, caméra, couleur de gelée, géométrie et profil automatique ; fusion désactivée, une puis quatre mascottes réelles, aucune lettre. Chrome visible, viewport **1280 × 860**, DPR par défaut. Après **8 s de chauffe**, la recette relève **trois fenêtres roulantes pleines de 180 images**, espacées de 3,1 s, pour chaque effectif. Elle conserve tous les relevés dans `review.json`, retient le plus grand p95 et la médiane des trois médianes. Le budget de 20 ms porte sur le plus grand p95 des deux effectifs.

Ces mesures de durée entre images dépendent du poste et de sa charge ; elles ne mesurent pas isolément le temps GPU. Elles portent sur la vue d’ensemble au repos après chauffe. Les parcours et gros plans conservent aussi leurs diagnostics mais ne remplacent pas ce protocole comparatif.

## Résultats Chrome

Recette finale : **job `tmp_26d764a5`, 101 s, code 0**, Chrome **155.0.8059.82**, aucune erreur JavaScript ni réseau. `review.json` conserve 17 captures et leurs diagnostics, les poses du parcours, les deux effectifs et les six fenêtres de performance.

| Mascottes | Médiane | p95 maximal | p95 des trois fenêtres |
| --- | --- | --- | --- |
| 1 | 16,7 ms | 17,1 ms | 16,8 / 17,1 / 16,8 ms |
| 4 | 16,7 ms | 18,6 ms | 17,7 / 18,0 / 18,6 ms |

Budget tenu : **18,6 ms au maximum**, médiane 16,7 ms. Les fenêtres ont chacune 180 images ; les vues à une et quatre mascottes utilisent le même profil `auto`.

Captures examinées : ensemble, vitrines et enseignes des cinq signatures, trois variantes de façade (`house-8`, `house-6`, `house-1`), marche jusqu’au faîte, mascotte sur chacun des tabliers, toast des deux ponts puis fontaine. Les poses de la marche dépassent le seuil du faîte ; le tracker réel confirme les deux traversées sèches. Les arbres ou la statue restent au premier plan de certaines vues de boutique ; les rendus Blender X2 offrent les façades entièrement dégagées.

**Contre-jour** : `07-statue-contre-jour.jpg`, caméra au nord-ouest de la statue, visée basse, direction horizontale opposée à la clé à **132°** (produit scalaire **−0,669**). Statue entière visible, liseré chaud aux bords et lueur du sucre. Ni la lumière douce existante (azimut −22°, élévation 52°, intensité 0,88), ni le shader, ni les eaux ne changent. La caméra est portée par le fichier importé dans Studio, sans suivi de personnage qui déplacerait le point visé.

Les premières tentatives plaçaient la caméra trop haut par suivi du personnage ou dans une toiture pour le contre-jour. Elles ne servent pas de preuve ; les captures finales ont été remplacées après inspection. Le contrôle d’import attend le changement de nom et le résultat du chargement, même si la section Fichier est repliée.

## CPU, rendus et périmètre

Blender CPU : job `tmp_ba00555e`, **79 s, code 0**, régénération complète, trois aperçus puis grille des toits. Les vues trois quarts, dessus et place ont été examinées : maisons et accessoires posés, pas de nouvelle collision visuelle, ouvertures des jardins lisibles. **198 sondes, écart maximal 1,500006 mm**, neuf points par pan. Le générateur contrôle aussi les emprises avant fusion et les budgets avant export (`footprints.json`, `blender.log`, `roofs.log`).

Modèle livré inchangé depuis X3 : **107 550 polygones sources / 120 000**, **14 meshes / 16**, **563 896 octets / 2,5 Mo**. La régénération n’introduit pas de changement de modèle en X5 ; les binaires X3 sont conservés pour éviter les variations d’ordre d’export Draco et les métadonnées Blender.

`npm run check` final **vert** : job `tmp_a2ad35e4`, **67 s, code 0**, sur les binaires livrés (`check.log`). La suite repasse notamment **72 assertions ville, 42 défis, 27 coach**, les exports JSON, les sols, les formes et l’eau ; build et `verify-dist` passent avec les décodeurs locaux. Les deux recettes JavaScript modifiées passent aussi `node --check`, et `git diff --check` est propre.

Le diff depuis la base `28dd437` a été relu : les seules exceptions aux fichiers gelés sont le chargement Draco de `salon.ts` en X0 et les trois champs du plan plus les solides de barrières/lampadaires en X3. Les cotes initiales, moteurs, SDF, entrées, contrôleur, statue et eaux ne changent pas.

## Limites conservées

- **X3 bloqué** pour la comparaison à la planche du propriétaire, absente du worktree et de la mission.
- **X4 bloqué** pour l’indice pendant Incarner : `coachQuiet()` dans `src/ui/chrome.ts` masque les indices pendant toute transaction. Les trois défis, leurs toasts au clavier et les compteurs sont validés ; l’indice apparaît après sortie du mode.
- Le gâteau, la tasse et le dôme restent décoratifs : la mascotte peut les traverser sur les toits. Ajouter leurs colliders exigerait `src/physics/scene-solids.ts` au-delà des seuls ajouts barrières/lampadaires autorisés.
- **C1 appartient à Claude**. Les aperçus Cycles CPU ne sont pas une lumière cuite dans l’application. La statue et les eaux de Claude sont intactes.

Aucun fichier hors périmètre n’a été modifié pour contourner ces limites. Les deux fichiers qui seraient nécessaires pour les lever sont `src/ui/chrome.ts` et des sections non autorisées de `src/physics/scene-solids.ts`. La planche absente est une référence à fournir, pas un fichier source à modifier.
