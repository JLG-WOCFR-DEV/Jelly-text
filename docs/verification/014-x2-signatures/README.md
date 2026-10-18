# X2 — Bâtiments signatures — 18 octobre 2026

Le générateur utilise `town_signatures.py` : boulangerie avec vitrine bombée, croissant, baguettes, pain et enseigne ; pâtisserie avec trois gâteaux et gâteau de toit haut de 72 mm jusqu’à la cerise (36 mm auparavant) ; tasse et soucoupe agrandies de 40 %, trois boucles de vapeur et théière ; halle festonnée sur quatre côtés avec trois paniers ; tour avec deux corniches, douze graduations en relief, aiguilles en réglisse, fenêtres en arc, huit nervures et queue de cerise.

Les vitrines sont décalées à droite des portes et les petites fenêtres passent au-dessus des auvents. Le gâteau et la soucoupe reposent sur le faîte. Les anneaux utilisent des courbes cycliques, sans deux bouchons superposés. Aucune cote du plan physique n’a changé.

**Budget final : 102 926 polygones sources, 14 meshes, GLB de 521 676 octets.**

## Recette

Commandes exécutées via `portly temp ... --path /Volumes/Dev/Code/Jelly-text-codex-014 --timeout 30m`, puis `portly wait` :

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town.py -- --previews --cpu-previews --out docs/verification/014-x2-signatures
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup assets/town/town.blend --python-exit-code 1 --python scripts/verify-town-roofs.py
node scripts/review-town-art.mjs http://127.0.0.1:5281/ docs/verification/014-x2-signatures signatures
npm run check
```

Les onze vues Blender ont été examinées : trois quarts, dessus, place, trois variantes de maisons et cinq bâtiments signatures. Les cadrages des boutiques ont été dégagés, celui de la tour élargi. Le premier gros plan de la tasse montrait une soucoupe coupée par le toit : son assise a été corrigée avant le dernier export.

## CPU et navigateur

- `footprints.json` : **886 pièces** vérifiées avant fusion, d’après leurs sommets transformés. Les pièces ordinaires dépassent au maximum de **19 mm** ; les auvents et enseignes qui peuvent dépasser gardent **60 mm** de passage au minimum. Ces règles sont des assertions du générateur.
- `roofs.log` : **198 impacts**, neuf points par pan ; écart maximal **1,5001 mm**. Les décorations centrales n’affleurent plus dans cette grille.
- `check-final.log` : suite complète `npm run check` sur l’état définitif. `build-final.log` conserve aussi le build et `verify-dist` après l’export.
- `art-review.json` : Chrome réel, WebGPU, ensemble et cinq cadrages rapprochés, sans erreur JavaScript ni réseau. **p95 18,1 ms, médiane 16,7 ms** pour l’ensemble à trois objets ; les cinq cadrages à une mascotte restent à **18,5 ms maximum** de p95 (180 images par fenêtre de mesure).

Le protocole de fixture valide désormais le document avant de le confier au lecteur de brouillon, avec un texte cohérent avec les objets. Les gestes Incarner, Échap et molette sont réels. Aucun événement de réussite n’est injecté.

## Limites

Les gros plans Blender montrent les détails sans mascotte ; les cadrages Chrome conservent la mascotte utilisée pour centrer la caméra. Les décorations de toit restent sans nouveaux solides : elle peut traverser le gâteau, la tasse ou le dôme, comme les décorations de la maquette initiale. Ajouter ces collisions exigerait de modifier la physique en dehors des ajouts autorisés du plan. La lumière Cycles des aperçus ne constitue pas la cuisson C1 de l’application. Aucun actif externe n’a été ajouté.
