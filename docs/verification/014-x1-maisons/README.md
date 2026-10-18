# X1 — Maisons en sucre — 18 octobre 2026

Toutes les maisons et les boutiques à deux pans passent par `house(pal, b)` dans `candy_kit.py`. Leurs cotes et la montée du toit sont celles du plan exporté, sans changement de physique.

Modèle final : **90 832 polygones sources, 14 meshes, 460 228 octets**. La grille de hauteur reste à **2,000 mm maximum** du plan physique.

- Murs crème arrondis à 4 mm, plinthe et cordon de glaçage de rayon 3 mm.
- Tablette de chocolat : carrés de 22 mm mesurés sur le pan, sillons de 2 mm et carrés épais de 9 mm. Le relief est creusé sous le plan marchable.
- Fondant rose : bombé limité à 1,5 mm, faîtage arrondi et festons de rayon 10 mm.
- Porte en arc, poignée caramel, deux marches décoratives de 1 et 2 mm : elles restent dans la tolérance du support physique existant.
- Deux fenêtres en façade, une sur chaque côté, croisillons et appuis. Trois dispositions données par la somme pondérée des caractères de l’identifiant modulo trois. Cheminées rayées de rayon 9 mm et coiffe rouge.

## Refaire la recette

Toutes les commandes ci-dessous ont été exécutées avec `portly temp ... --path /Volumes/Dev/Code/Jelly-text-codex-014 --timeout 30m`, puis `portly wait` :

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/build-town.py -- --previews --cpu-previews --out docs/verification/014-x1-maisons
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup assets/town/town.blend --python scripts/verify-town-roofs.py
node scripts/review-ville.mjs http://127.0.0.1:5281/ docs/verification/014-x1-maisons/chrome
npm run check
npm run build
node scripts/verify-dist.mjs
```

## Preuves

Les vues Blender trois quarts, dessus, place et les trois maisons ont été examinées. Variantes : `house-8` (0), `house-6` (1), `house-1` (2). Corrections issues de cette inspection : sens des faces de toit, fenêtres latérales hors de leur maison, pignons crème visibles dans les sillons, cordons traversant les carrés, faces coplanaires au raccord des pignons et des croisillons. Les matrices des primitives sont désormais explicites. Le grain est déterministe et cuit dans les sommets ; le kit emploie du BMesh local pour éviter la réévaluation de toute la scène à chaque détail.

Blender CPU : **198 sondes**, neuf par pan pour onze bâtiments. Chaque impact est comparé à la rampe du plan ; journal complet dans `roofs.log`. Les budgets de polygones et de meshes sont aussi des assertions avant l’export. `npm run check` est vert (`check.log`, job `tmp_2774a3ad`, code 0). Un build et `verify-dist` ont été rejoués sur le modèle définitif (`build-final.log`).

Chrome réel, WebGPU : vue d’ensemble, entrée dans la fontaine au clavier et cadrage sur la statue dans `chrome/review.json`. Les trois gros plans des variantes sont les vues Blender. **p95 17,6 ms, médiane 16,7 ms**, sur 180 images. Aucune erreur JavaScript ni réseau.

## Limites et incidents de recette

Eevee a bloqué après une vue lors d’une passe ; ce job a été arrêté via Portly. L’option `--cpu-previews` fournit les six preuves avec Cycles sur CPU, 16 échantillons et quatre threads. Cette lumière d’aperçu ne constitue pas la lumière cuite C1 de l’application.

Les tentatives expérimentales de cadrage automatique ont échoué : la fixture ne contenait plus la lettre J mais conservait son texte source, ce qui la rendait invalide et ramenait le rechargement au salon. Ce diagnostic a été établi en X2 ; l’hypothèse initiale d’un brouillon écrasé était erronée. Les échecs sont conservés dans `experiments/`, sans valeur d’acceptation. La recette validée ici est `review-ville.mjs`. Aucun succès de jeu n’est injecté. Le modèle et le code de rendu de la statue et de l’eau restent ceux de Claude.


Complément de recette X5 : les trois variantes ont aussi leurs [gros plans dans Chrome](../014-x5-recette/README.md), `variante-house-8.jpg`, `variante-house-6.jpg`, `variante-house-1.jpg`. Le cadrage passe désormais par une composition normale importée dans Studio ; les limites des fixtures expérimentales ci-dessus sont levées dans cette recette ultérieure.
