# X4 — Défis de la mini-ville — 18 octobre 2026

**Bloqué : l’indice de toit ne peut pas apparaître pendant Incarner sans modifier `src/ui/chrome.ts`, hors périmètre du lot.** Sa règle `coachQuiet()` refuse toute transaction ; Incarner ouvre précisément une transaction. L’indice ajouté dans `coach.ts` est mémorisé une fois et apparaît dès la sortie de ce mode. Cette limite n’a pas été contournée dans le produit.

## Livré

Trois défis pour la mascotte incarnée : appui réel sur `town:tower`, traversée complète et sèche de chacun des deux tabliers dans la même session, deux secondes cumulées de simulation acceptée dans le bassin rond. Une entrée dans la rivière, un seul pont ou un instantané en pause ne suffisent pas. Un changement de mascotte remet la progression partielle à zéro.

La carte conserve les sept défis existants et ajoute la section Mini-ville, son compteur indépendant et un accès au décor. Les toasts utilisent la bulle existante. Dans `runtime.ts`, seul l’instantané du tracker change : temps accepté et profondeur de pataugeage ; aucun contrôle ni moteur ne change.

## Refaire

Commandes à exécuter via `portly temp '<commande>' --path /Volumes/Dev/Code/Jelly-text-codex-014 --timeout 30m`, puis `portly wait` :

```sh
node --experimental-strip-types scripts/verify-challenges.ts
node --experimental-strip-types scripts/verify-coach.ts
node scripts/review-town-challenges.mjs http://127.0.0.1:5281/ docs/verification/014-x4-defis
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town.py -- --previews --cpu-previews --view trois-quarts,dessus,place --out docs/verification/014-x4-defis
npm run check
```

La recette charge une composition validée à une seule mascotte, puis commande la vraie interface et les touches fléchées. Elle lit les diagnostics et le journal des succès ; elle n’injecte aucun événement de réussite. Les deux ponts sont traversés dans une promenade continue. Les captures des toasts sont prises dès la réussite, avant qu’une nouvelle touche ne masque la bulle.

## Vérifications

CPU : 42 assertions de défis avec la vraie physique (tour, deux ponts, fontaine, rivière négative, un seul pont négatif, temps accepté et remise à zéro), 27 assertions du coach et typecheck verts (`challenges.log`, job `tmp_c17a02ef`). `npm run check` complet vert, job `tmp_9555cf08`, code 0, 68 s (`check.log`).

Chrome réel WebGPU : trois défis réussis au clavier, trois toasts exacts capturés, journal contenant uniquement les trois succès attendus, compteur Mini-ville **3 / 3** et Salon **0 / 7**. `review.json` conserve les poses et les états d’appui de la promenade continue sur les deux ponts. Recette finale : job `tmp_cda32e3e`, 39 s, code 0. Aucune erreur JavaScript ni réseau. **p95 16,8 ms, médiane 16,7 ms, 180 images** en fin de parcours ; maximum relevé sur les captures : **17,8 ms**.

Le pilotage de recette suit des segments avec une visée courte pour rester au milieu des tabliers. Entre les ponts, la touche Espace permet de franchir un obstacle si le trajet se bloque. Les traversées elles-mêmes se font sans saut commandé. Les premières tentatives dérivaient au garde-corps ou tombaient hors du second tablier : elles n’ont pas validé le défi, ce qui a permis de corriger le pilotage de recette.

Les vues Blender trois quarts, dessus et place ont été régénérées et examinées (job `tmp_ebe979bb`, 79 s, code 0). Aucun changement de géométrie dans ce lot : **107 550 polygones, 14 meshes, GLB 563 896 octets**. Les barrières, lampes et bâtiments restent placés au sol ; aucun nouveau chevauchement. La statue et les jets sont créés à l’exécution et se vérifient dans Chrome, pas dans ces rendus Blender. Les fichiers binaires identiques en contenu de modèle ont été conservés à leur version X3 pour éviter le bruit de régénération.

## Limites

Pour satisfaire l’affichage de l’indice pendant la première promenade, il faudrait autoriser une adaptation ciblée de `src/ui/chrome.ts` : reconnaître la transaction Incarner comme contexte compatible. Ce fichier n’a pas été modifié. Les détails décoratifs de toiture restent soumis à la limite de collision signalée en X2.
