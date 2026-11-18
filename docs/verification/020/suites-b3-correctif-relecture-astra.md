# Suites de recettes B3 après correction · Relecture Astra

**Avis favorable aux trois corrections demandées.** Le serveur doit être nommé, une conversation masquée fait échouer le parcours, et la sonde Décor doit observer l’animation qu’elle annonce ralentir. La recette générale d’ergonomie passe au premier essai sur le port 5275.

Révision relue le 19 novembre 2026 sur `codex/020-relecture-b3`, lot `bb3d1e6`, état `8013d48`. Le diff depuis `0d75dea` touche trois scripts de vérification, la note de Sol et le plan. La [réponse de Sol](b3-relecture-codex.md) et les deux témoins de la première relecture (branche `astra/020-relecture-suites-b3`, commit `07dd111`) servent de points de comparaison.

## Corrections vérifiées

| Réserve précédente | Avant | Sur la révision relue |
| --- | --- | --- |
| P2 · URL implicite | Sans argument, le wrapper choisissait le port 5282. | Sortie 1 avec demande d’URL avant l’appel à `review()`. Le parcours avec l’URL 5275 explicite aboutit. [Journal sans argument](../../../artifacts/020/astra/suites-b3-correctif/sans-url.log). |
| P2 · Dialogue invisible accepté | À 390 px, la recette enregistrait le dialogue masqué de Guimauve, de surface nulle et sans commande visible. | Même panneau présent et masqué, cinq observations à 0 × 0. La recette s’arrête en attendant le dialogue visible du voisin nommé. La dernière étape acceptée est celle des poches. [Témoin masqué](../../../artifacts/020/astra/suites-b3-correctif/dialogue-masque/1/review.json). |
| P3 · Ralentissement de Décor non prouvé | La sonde acceptait une première ouverture privée d’animation par CSS. | Ouverture normale avec `jello-in` active à 16,3 ms, vitesse de lecture confirmée à 0,1. Le même panneau rendu sans animation fait échouer la sonde au bout de 90 s, avant la première capture de succès. L’observateur indépendant voit le panneau avec zéro animation et `animation-name: none`. [Sonde ordinaire](../../../artifacts/020/astra/suites-b3-correctif/b3-controle-codex/1/review.json) et [témoin sans animation](../../../artifacts/020/astra/suites-b3-correctif/decor-sans-animation/1/animations-temoin.json). |

## Défauts classés

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | Aucun constat sur ces corrections. Les deux P2 précédents sont levés. |
| P3 | **Un atelier invisible peut encore passer l’étape « Fabriquer ».** Dans `scripts/village-ergonomie.mjs`, après l’appui sur Action devant la halle, seul le débordement horizontal du document est contrôlé. En masquant uniquement « Atelier de la halle » par CSS, le parcours accepte ses deux captures et se termine normalement. À 390 et 320 px, les sept boutons sont présents dans le DOM, la surface du panneau est nulle et aucune commande n’est visible. L’assertion indépendante échoue. Attendre le dialogue nommé et une recette visible, puis vérifier le débordement. |

Le témoin de l’atelier échoue deux fois de la même manière, GPU à 58 puis 67 %. Les captures montrent la halle et la mascotte à l’extérieur, sans liste de fabrication. [Premier témoin](../../../artifacts/020/astra/suites-b3-correctif/atelier-masque/1/review.json), [rejeu isolé](../../../artifacts/020/astra/suites-b3-correctif/atelier-masque/2/review.json) et [capture masquée à 390 px](../../../artifacts/020/astra/suites-b3-correctif/atelier-masque/1/village-atelier-390.jpg).

## Recettes et captures

- Types racine et packages verts. Les 115 tests CPU du groupe par défaut passent. Les six chemins et leur masque passent sur 100 graines. En physique, sur le plateau à 0,207 m, l’ancien départ à 0,22 m finit sous le plateau. Le nouveau départ à 0,307 m pose le bas du corps à 0,207 m. Dans Chrome, les centres se stabilisent à 0,246 m en automatique et à 0,244 m avec hauteur imposée. [Règles et contrôle physique](../../../artifacts/020/astra/suites-b3-correctif/regles.log).
- Trois ouvertures de Décor à 320 × 640, avec animation ralentie, ordinaire, puis mouvement réduit. À chaque fois, le panneau va de x = 12 à 308 et finit à y = 628. Les commandes mesurées atteignent 44 px dans les deux axes. Les trois captures et celle du plateau ont été regardées. GPU à 69 % au départ.
- `ergonomie` verte, 27 captures regardées, GPU à 68 %, zéro erreur JavaScript ou de rendu. À 320 px, la bulle de Guimauve mesure 296 × 252,8 px. À 390 px, elle mesure 366 × 231,8 px. La réplique est complète, avec quatre choix et le bouton Fermer aux deux largeurs. Sur cette branche, la bulle chevauche toujours le bandeau du village. « Aménager » présente huit boutons et tient dans les deux viewports. Les deux captures ordinaires de l’atelier montrent son titre et les recettes. [Rapport](../../../artifacts/020/astra/suites-b3-correctif/ergonomie/1/review.json), [dialogue à 320 px](../../../artifacts/020/astra/suites-b3-correctif/ergonomie/1/village-dialogue-320.jpg) et [atelier à 320 px](../../../artifacts/020/astra/suites-b3-correctif/ergonomie/1/village-atelier-320.jpg).

## Limites

Les deux rouges de la première relecture d’`ergonomie` restent consignés sur `0d75dea`. Leur cause demeure indéterminée. Les 31/31 recettes village sur le correctif sont le résultat de Sol. Astra a rejoué les recettes ciblées sur Chrome de bureau avec émulation tactile. Cadence non mesurée, téléphone physique, build de distribution et suite globale non vérifiés dans cette passe.
