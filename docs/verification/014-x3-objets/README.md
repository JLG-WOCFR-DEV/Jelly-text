# X3 — Jardins, lampadaires et bonbons — 18 octobre 2026

**Bloqué : comparaison avec la planche originale impossible, car cette image n’est pas présente dans le worktree ni jointe à la mission.** Les objets et leurs vérifications techniques sont livrés ; les vues ont été comparées à la maquette précédente et à la description du plan, sans prétendre avoir comparé l’image du propriétaire.

## Livré

- Cinq jardins à piquets et lisses blancs, portés par le nouveau champ `fences`. Les portes gardent **78 mm libres entre les piquets** et **82 mm entre les solides**, centrés sur leur façade déterministe.
- Quatre lampadaires en réglisse à globes crème, deux près de la place et deux près des ponts. Leurs pieds, poteaux et globes ont des solides dédiés.
- Trois formes de bonbons : gélifié, berlingot coussin et guimauve à spirale blanche. Chaque bonbon conserve sa position et la couleur indiquée par le plan.
- Une variante d’arbre à trois boules, choisie par l’index ; les autres arbres, les bancs et les poteaux restent présents.
- Les trois paniers de la halle passent dans le champ partagé `baskets`.

Dans `town-layout.ts`, seuls les trois champs autorisés `fences`, `lamps`, `baskets` sont ajoutés. Dans `scene-solids.ts`, seuls les solides des barrières et lampadaires sont ajoutés, avec le comportement du mobilier sautable.

**Budget : 107 550 polygones sources, 14 meshes, 563 896 octets de GLB.** Les petits piquets utilisent des volumes simples et des coiffes lisses à faible résolution, pour garder ce budget à distance de jeu.

## Refaire

Via `portly temp ... --path /Volumes/Dev/Code/Jelly-text-codex-014 --timeout 30m`, puis `portly wait` :

```sh
node --experimental-strip-types scripts/export-town-layout.mjs
node --experimental-strip-types scripts/verify-town.ts
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town.py -- --previews --cpu-previews --out docs/verification/014-x3-objets
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup assets/town/town.blend --python-exit-code 1 --python scripts/verify-town-roofs.py
node scripts/review-ville.mjs http://127.0.0.1:5281/ docs/verification/014-x3-objets/chrome
node scripts/review-town-art.mjs http://127.0.0.1:5281/ docs/verification/014-x3-objets props
npm run check
```

## Vérifié

Les vues Blender trois quarts, dessus, place et les gros plans des trois jardins ont été examinés : piquets reliés, ouvertures devant les portes, pieds au sol, lampes dégagées des auvents et des ponts, formes et couleurs des bonbons lisibles.

CPU : **72 assertions `verify-town`**, dont les 54 précédentes et les contrôles des cinq passages à partir des solides réels ; 25 spans de barrières et 12 solides de lampadaires. Les ponts, les toits, la tour, la halle et la baignade repassent. La grille Blender donne **198 sondes à 1,5001 mm maximum**. `npm run check` est vert (`check.log`, job `tmp_50c6fe4d`, code 0), y compris la concordance du JSON exporté.

Chrome réel, WebGPU : ensemble, nouveaux objets, marche au clavier jusqu’à la fontaine et cadrage de la statue, sans erreur JavaScript ni réseau (`chrome/review.json`, `art-review.json`). **p95 18,7 ms, médiane 16,7 ms**, sur 180 images dans les deux mesures. Les captures réelles sont dans ce dossier.

## Limites

La conformité à la planche du propriétaire reste à vérifier sur l’image originale ; c’est le blocage du lot dans le plan. Aucun fichier de code hors périmètre n’était nécessaire pour les objets livrés. Aucun actif externe, texture ou lumière d’exécution supplémentaire n’a été ajouté.
