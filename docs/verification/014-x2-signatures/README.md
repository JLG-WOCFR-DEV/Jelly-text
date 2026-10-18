# X2 — Bâtiments signatures et collisions partielles — 18 octobre 2026

## Historique de la livraison artistique

Le générateur utilise `town_signatures.py` : boulangerie avec vitrine bombée, croissant, baguettes, pain et enseigne ; pâtisserie avec trois gâteaux et gâteau de toit haut de 72 mm jusqu’à la cerise (36 mm auparavant) ; tasse et soucoupe agrandies de 40 %, trois boucles de vapeur et théière ; halle festonnée sur quatre côtés avec trois paniers ; tour avec deux corniches, douze graduations en relief, aiguilles en réglisse, fenêtres en arc, huit nervures et queue de cerise.

Les vitrines sont décalées à droite des portes et les petites fenêtres passent au-dessus des auvents. Le gâteau et la soucoupe reposent sur le faîte. Les anneaux utilisent des courbes cycliques, sans deux bouchons superposés. Aucune cote du plan physique n’a changé.

**Budget final : 102 926 polygones sources, 14 meshes, GLB de 521 676 octets.**

### Recette

Commandes exécutées via `portly temp ... --path /Volumes/Dev/Code/Jelly-text-codex-014 --timeout 30m`, puis `portly wait` :

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town.py -- --previews --cpu-previews --out docs/verification/014-x2-signatures
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup assets/town/town.blend --python-exit-code 1 --python scripts/verify-town-roofs.py
node scripts/review-town-art.mjs http://127.0.0.1:5281/ docs/verification/014-x2-signatures signatures
npm run check
```

Les onze vues Blender ont été examinées : trois quarts, dessus, place, trois variantes de maisons et cinq bâtiments signatures. Les cadrages des boutiques ont été dégagés, celui de la tour élargi. Le premier gros plan de la tasse montrait une soucoupe coupée par le toit : son assise a été corrigée avant le dernier export.

### CPU et navigateur

- `footprints.json` : **886 pièces** vérifiées avant fusion, d’après leurs sommets transformés. Les pièces ordinaires dépassent au maximum de **19 mm** ; les auvents et enseignes qui peuvent dépasser gardent **60 mm** de passage au minimum. Ces règles sont des assertions du générateur.
- `roofs.log` : **198 impacts**, neuf points par pan ; écart maximal **1,5001 mm**. Les décorations centrales n’affleurent plus dans cette grille.
- `check-final.log` : suite complète `npm run check` sur l’état définitif. `build-final.log` conserve aussi le build et `verify-dist` après l’export.
- `art-review.json` : Chrome réel, WebGPU, ensemble et cinq cadrages rapprochés, sans erreur JavaScript ni réseau. **p95 18,1 ms, médiane 16,7 ms** pour l’ensemble à trois objets ; les cinq cadrages à une mascotte restent à **18,5 ms maximum** de p95 (180 images par fenêtre de mesure).

Le protocole de fixture valide désormais le document avant de le confier au lecteur de brouillon, avec un texte cohérent avec les objets. Les gestes Incarner, Échap et molette sont réels. Aucun événement de réussite n’est injecté.

### Limites

Les gros plans Blender montrent les détails sans mascotte ; les cadrages Chrome conservent la mascotte utilisée pour centrer la caméra. Les décorations de toit restent sans nouveaux solides : elle peut traverser le gâteau, la tasse ou le dôme, comme les décorations de la maquette initiale. Ajouter ces collisions exigerait de modifier la physique en dehors des ajouts autorisés du plan. La lumière Cycles des aperçus ne constitue pas la cuisson C1 de l’application. Aucun actif externe n’a été ajouté.


## Livraison D — gâteau et tasse, dôme bloqué

### Implémenté

Six solides cylindriques suivent les cotes du modèle existant : trois étages du gâteau, soucoupe, tasse et surface du thé. Les cotes sont regroupées près des bâtiments dans `town-layout.ts`, avec leur miroir `assets/town/layout.json` actualisé par `export-town-layout.mjs`. Aucune cote de bâtiment, aucun GLB, générateur ou fichier de lumière n'a changé. Les minuscules cerises, tiges, anses et vapeur restent décoratives.

### Testé sur CPU

`verify-town` : **76 assertions vertes**, dont les **72 préexistantes conservées**, plus les supports et trois chutes de vraie mascotte. Hauteurs des pieds après stabilisation : **252,660 mm** sur le gâteau, **200,600 mm** sur la soucoupe, **231,100 mm** sur le thé ; écarts aux cotes calculées du modèle inférieurs à 0,001 mm. `verify-challenges` garde ses **1 742 assertions** vertes, dont la tour, les ponts et la fontaine. Journaux `livraison/cpu.log`, `livraison/challenges.log`.

### Vérifié dans le navigateur

`node scripts/review-town-roof-collisions.mjs http://127.0.0.1:5283/ docs/verification/014-x2-signatures/livraison` : Chrome installé et visible, WebGPU. Documents de recette validés, chute depuis 48 cm puis cadrage par Incarner et molette réels. Mascotte posée (`grounded=1`) sur gâteau, soucoupe et thé ; captures examinées. Positions du centre **289 / 237 / 267 mm**, cohérentes avec les pieds CPU et la demi-hauteur du fantôme. **p95 18,1 / 17,7 / 18,0 ms**, médiane **16,7 ms**. Aucun succès injecté, aucune erreur JavaScript.

`npm run check` vert sur la livraison conservée (`livraison/check.log`) ; les cinq recettes historiques sont rejouées dans `livraison/regressions/`.

### Bloqué — dôme et identité du support du défi

Une proposition de dôme à 50 cylindres concentriques a passé **383 assertions `verify-town`**, toutes les 72 anciennes comprises. L'erreur de surface maximale sur la grille est de **1 mm** et une mascotte tombe réellement dessus à **364 mm** de hauteur de pieds (`cpu-dome-proposition.log`). Mais `verify-challenges` échoue ensuite sur l'assertion existante **« climbing the tower reaches actual top support »** (`challenges-dome-proposition.log`). Le tracker exige `support.id === "town:tower"` ; les appuis deviennent `town:tower-dome-*`.

Il faut donc autoriser **`src/services/challenges.ts` dans ce lot**, pour reconnaître explicitement les appuis du dôme comme dessus de tour. Ce fichier n'a pas été modifié au lot D. Renommer ou dupliquer les identifiants de solides pour forcer la réussite contournerait la règle ; cela n'a pas été fait. Le dôme est retiré de la livraison, dont le check reste vert. Le patch `proposition-dome-non-appliquee.patch` archive les solides, les sondes et la correction minimale proposée au tracker ; cette correction n'a pas été appliquée ni validée. La collision du dôme reste à livrer.

### Limites

Le lot D est **partiel** : gâteau et tasse livrés, dôme encore traversable. Aucun téléphone physique. Aucun rendu Blender régénéré conformément à l'interdiction de ce tour. Le seul fichier hors périmètre nécessaire au déblocage est `src/services/challenges.ts`.

### Dôme livré après fusion — 18 octobre 2026 (Claude)

La proposition archivée est appliquée telle quelle après la fusion du plan 015 : les 50 appuis concentriques du dôme, les sondes de `verify-town`, et dans `src/services/challenges.ts` la reconnaissance des appuis `town:tower-dome-*` comme dessus de tour. Résultats : `verify-town` donne 383 assertions et `verify-challenges` 1 742 assertions, toutes vertes. `npm run check` est vert. `review-ville` passe sans erreur navigateur, avec un p95 de 17,5 ms pour 1 comme pour 4 mascottes, contre 17,9 ms avant le dôme : les 50 solides n'ont pas de coût mesurable.
