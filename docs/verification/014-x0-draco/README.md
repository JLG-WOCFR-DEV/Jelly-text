# X0 — Draco local — 18 octobre 2026

Les exports Blender utilisent Draco niveau 6, positions 14 bits et normales 10 bits. Ville : 481 432 octets (98 992 polygones, 14 meshes). Rivière : 218 728 octets. Les trois décodeurs de Three.js 0.185.1 sont copiés dans `public/draco`, sans CDN ; le build les recopie et `verify-dist` compare leurs octets. Le chargeur libère son worker après chaque chargement.

Recette, via `portly temp` puis `portly wait`, depuis ce worktree :

```sh
node scripts/review-ville.mjs http://127.0.0.1:5281/ docs/verification/014-x0-draco/town
node scripts/review-riviere.mjs http://127.0.0.1:5281/ docs/verification/014-x0-draco/river
node scripts/review-salon-basin.mjs http://127.0.0.1:5281/ docs/verification/014-x0-draco/salon
npm run check
```

Chrome réel, WebGPU : ville et fontaine, rivière et dérive (7,8 cm), salon non compressé et bassin. Rapports JSON et captures dans les sous-dossiers. Ville : p95 17,7 ms, médiane 16,7 ms sur 180 images. Comparaison visuelle de `town/01-mini-ville.jpg` avec la capture avant compression du 18 octobre : aucun écart visible du décor. Les trois rendus Blender ont été examinés.

La première tentative (`before`) a capturé la compilation et a échoué : les recettes attendaient seulement un attribut `hidden` transitoire. Elles attendent désormais le diagnostic de la scène active. Cette tentative est conservée comme preuve de l'échec, pas comme référence visuelle.

CPU : suite complète `npm run check`, journal `check.log`. Aucun changement de physique. Limite : pas de simulation de coupure réseau ; tous les fichiers du décodeur sont locaux et leur présence en distribution est vérifiée.
