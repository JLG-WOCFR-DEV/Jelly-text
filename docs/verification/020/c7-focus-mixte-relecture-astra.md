# C7 · Reprendre une recette après un clic ou un toucher

**Avis favorable. Le P3 de reprise au clavier est levé.** Après avoir sélectionné « Statue de nounours » au milieu de la liste, Tab puis Maj+Tab rendent le focus à la statue, qui reste lisible. La souris, le toucher émulé et les flèches donnent ce résultat dans le témoin qui échouait sur `34c1304`.

Relecture du lot `9103705` et de son état `cf04ee3` sur `codex/020-c7`, depuis `34c1304`. Le changement dans `src/ui/village.ts` synchronise l’unique ligne tabulable avec la recette qui reçoit le focus. La sonde de Sol ajoute les deux parcours au pointeur. Le reste du diff consigne les résultats. [Note de Sol](c7-relecture.md).

| Priorité | Avis |
| --- | --- |
| P1 | Aucun constat. |
| P2 | Aucun constat sur cette reprise. Les 22 recettes restent accessibles à la manette simulée. |
| P3 | La perte de la ligne après le pointeur est corrigée. Aucun défaut résiduel relevé dans les parcours ci-dessous. |

## Rejeu du défaut

À 390 × 740, le témoin d’Astra faisait revenir la première recette, « Banc en guimauve », après le clic ou le toucher de la treizième. Sur la version livrée, les deux gestes placent « Statue de nounours » dans le cycle Tab dès qu’elle reçoit le focus. Tab remonte au bouton « Retour au Sucrophone » et Maj+Tab ramène la statue à l’écran. Dans ce témoin, le panneau passe de 920 à 0 puis à 961 px de défilement. Dans la sonde de Sol, il part et revient à 961 px. Les captures montrent l’encadrement de la statue dans les deux cas. [Ancien rouge](../../../artifacts/020/astra/c7-correctif/focus-mixte/2/review.json), [même témoin après correction](../../../artifacts/020/astra/c7-focus-mixte/mixte-original/1/review.json) et [capture après toucher](../../../artifacts/020/astra/c7-focus-mixte/mixte-original/1/doigt-retour.jpg).

À 320 × 568 et 390 × 740, j’ai ensuite cliqué sur le titre de la statue, puis touché les ingrédients de la dernière recette, « Arrosoir en sucre d’orge », sans fermer la liste. Pour chaque sélection, Maj+Tab atteint « Fermer » et Tab retrouve la recette. Dans l’autre sens, Tab atteint « Retour au Sucrophone » et Maj+Tab retrouve la même recette. Une seule ligne a `tabindex="0"`, son cadre est entièrement visible après chacun des retours, et Échap restitue le bouton du téléphone. [Quatre cas et positions de défilement](../../../artifacts/020/astra/c7-focus-mixte/inverse/1/review.json) et [dernière recette après toucher à 320 px](../../../artifacts/020/astra/c7-focus-mixte/inverse/1/320-tap.jpg).

## Recettes et limites

Sur Portly 5275, types racine et packages verts, **115/115 tests CPU**. Les cinq parcours Chrome passent au premier essai, GPU initial de 50 à 74 %, sans erreur JavaScript ou de rendu recensée. La sonde C7 observe les trois minutes 08:09, 08:10 et 08:11. La croix et le stick permettent chacun de lire entièrement les 22 lignes dans les deux sens. `village-phone` effectue les 24 accès aux huit destinations sur les trois largeurs. Les captures du menu, de la carte, du parcours à la manette et de la reprise au pointeur ont été regardées. [Parcours de la liste](../../../artifacts/020/astra/c7-focus-mixte/lecture-complete/1/review.json) et [parcours du téléphone](../../../artifacts/020/astra/c7-focus-mixte/village-phone/1/review.json).

Cadence non mesurée. Essais sur Chrome de bureau avec tactile et manette simulés. Téléphone physique, manette physique, lecteur d’écran système et build de distribution non vérifiés dans cette passe. Les 31/31 recettes village sont le résultat de Sol.
