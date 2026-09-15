# Qualité des caractères — 13 septembre 2026

Le S initial contenait deux demi-arcs disjoints. La coupure était visible dans
la scène « SOS » et reproductible sur une coupe du champ de distance, avec ou
sans arrondi. Le 2 présentait aussi une coupure sans arrondi ; le crochet du ?
était discontinu et les points de ? et ! rejoignaient leur trait avec l’arrondi
par défaut.

## Corrections

- S, 2 et ? utilisent des courbes de Bézier reliées par des extrémités communes.
- Les points de ? et ! restent séparés sur la plage de rondeur autorisée.
- Les arcs elliptiques sont subdivisés selon une tolérance de 0,003 unité de
  hauteur, au lieu de nombres de segments choisis caractère par caractère.
- Les courbes sont calculées une fois au chargement et restent des capsules
  partagées par les champs CPU et GPU. La résolution des briques est inchangée.

## Vérifications

`npm run check`, exécuté via Portly : succès.

`scripts/verify-glyphs.ts` contrôle la continuité des caractères A–Z et 0–9,
la séparation des points, les ouvertures du S et du O et l’erreur de courbe
du O face à une ellipse analytique. La continuité est contrôlée avec une
rondeur de 0, 0,2, 1 et 2. L’erreur maximale mesurée du O est de 0,00292 unité.

Le caractère le plus détaillé utilise 40 primitives ; 32 exemplaires prennent
1 280 primitives sur les 2 048 disponibles. Le test effectue aussi l’encodage
réel de cette scène dans le tampon GPU.

La page `/scripts/verify-glyphs-gpu.html`, servie par Vite, exécute les contrôles
CPU/WebGPU : **17 scénarios réussis**, dont S, 2, ? et !. Ce contrôle vérifie
les distances et les propriétés optiques ; il ne constitue pas un benchmark.

Vérification visuelle dans l’application : « SOS » est continu et lisible
avec la recette Gelée. Les accents et les glyphes non redessinés conservent
leurs définitions, avec des arcs plus précis lorsqu’ils en utilisent.
