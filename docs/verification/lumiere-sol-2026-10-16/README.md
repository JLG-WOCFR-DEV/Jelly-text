# Sa lumière au sol — 16 octobre 2026

Lot 1 du [plan 009](../../../plans/009-ameliorations-codex.md), R7 du plan 008.

## Implémenté

`ground-light.ts` lit le même cycle `BreathStyle` que la peau : rayon et intensité varient de ±8 % quand la mascotte respire au repos. Le même poids arrête la respiration en mouvement ou pendant une prise. La teinte d’humeur est passée en paramètre : chaude dans la joie, plus pâle avec la fatigue. Aucun changement dans `mascot-mood.ts`, le visage ou les sons.

L’ombre conserve son unique dessin instancié : matrice, intensité et attribut de teinte seulement. La caustique est modulée au moment de lire sa texture, dans les matériaux existants. Cette modulation n’invalide pas la capture : les trois passes d’entrée, sortie et projection restent les mêmes, sans nouvelle passe ni nouvelle texture.

La mosaïque du bassin reçoit une seule combinaison avec la caustique de l’eau, atténuée pour la gelée et plafonnée à l’intensité maximale existante de l’eau. Le bois caché sous la cuve ne double pas cette lumière.

## Vérifié dans le navigateur

Chrome, 1280 × 860, DPR 1, adaptateur `apple / metal-3`, qualité Haute. Recette `scripts/review-ground-light.mjs`, Portly `tmp_fae8400c` : aucune erreur navigateur.

- Bois, salon, céramique, travertin et bassin inspectés, sans débordement de l’interface ni tache brûlée dans l’eau.
- Planche contrôlée aux phases **0 ; 1,7 ; 3,4 s** d’un cycle de respiration. Le scénario fixe le cycle partagé de la peau et de la lumière pour comparer le même cadrage. Les `simulationTime` réels sont conservés dans le rapport : ces images ne sont pas trois arrêts exacts de l’horloge physique.
- Contrôle séparé avec l’horloge réelle : facteur de rayon mesuré entre **0,920712 et 1,079968** sur un cycle.
- Pause : matrices, teintes et intensités identiques après 600 ms. Mouvement réduit : rayon et intensité restent à 1.
- Huit mascottes en Tempête, après échauffement : **1 196 images sur 20 s ; médiane 16,7 ms ; p95 18,6 ms ; maximum 50,4 ms**. Le plafond p95 de 20 ms est respecté sur ce desktop ; aucune conclusion mobile.

![Phase 0 s](bois-0.jpg)

![Phase 1,7 s](bois-1.7.jpg)

![Phase 3,4 s](bois-3.4.jpg)

![Huit mascottes en Tempête](huit-tempete.jpg)

Les autres sols et le mouvement réduit figurent dans ce dossier. Valeurs détaillées : [review.json](review.json).

**Limite de sol existante.** Les contacts sont visibles dans le salon, sur bois, céramique et travertin. Dans le bassin, leur plan existant reste sous la mosaïque opaque : aucune nouvelle ombre sur la mosaïque n’a été ajoutée. La caustique, elle, y est bien reçue.

## Testé sur CPU

`verify-contact-shadows` : **28 assertions**, dont phase commune, amplitude bornée, teintes joie/fatigue, mouvement réduit, pause, deux relectures identiques des valeurs et absence de nouvelle capture lors d’un changement de lumière. Le test de passes utilise un renderer doublé ; il ne mesure pas le GPU.

`npm run check` **vert**, Portly `tmp_169fd525` : tests, TypeScript, build et contrôle des assets compilés.
