# Contours de fusion — 25 septembre 2026

La surface commune subdivise maintenant chaque triangle en quatre lorsqu’elle contient une mascotte. Les nouveaux milieux d’arête sont projetés sur le champ implicite près du personnage. Les lettres seules conservent le chemin incrémental précédent.

## Résultat mesuré sur le vrai GPU

La recette `/scripts/review-fusion.html` permet de lire ponctuellement les buffers produits par WebGPU. L’inspecteur vérifie les plages de dessin, les positions finies, les normales et les arêtes ouvertes. Le rapprochement des sommets utilise une tolérance de 1 µm, afin de ne pas confondre les arrondis float32 avec une fissure.

L’erreur ci-dessous est la distance au champ implicite, au centre des facettes (95e percentile). La référence avant subdivision est reconstruite à partir des trois coins conservés de chaque triangle parent ; les deux mesures portent donc sur la même pose et le même maillage de départ. Ce n’est pas une mesure en pixels ni une moyenne de captures avant/après.

| Cas | Triangles parents | Après subdivision | Sommets dessinés | Arêtes ouvertes |
| --- | ---: | ---: | ---: | ---: |
| Deux mascottes, taille 0,5 | 0,599 mm | 0,175 mm | 9 408 | 0 |
| Mascotte + B, taille 1, région de mascotte | 0,297 mm | 0,083 mm | 37 632 | 0 |
| Deux mascottes, taille 2 | 0,148 mm | 0,043 mm | 157 632 | 0 |

Le contour est nettement moins polygonal. La subdivision n’ajoute aucune pommette ni aucun accessoire au visage.

## Allocation et coût

Le pool reste à **77 670 448 octets**. Une passe compte les triangles, puis une passe attribue des plages compactes dans les buffers existants. Les briques vides ne réservent plus de sommets en mode subdivisé. La résolution du champ reste à 5,4 mm et le plafond à 384 briques.

Le champ reste calculé uniquement dans les briques modifiées. En revanche, quand une union contenant une mascotte change, les triangles de l’ensemble du maillage commun sont réécrits pour suivre les nouvelles plages compactes. Au repos, aucune passe de maillage n’est relancée. Le coût de grandes scènes mixtes devra être mesuré séparément.

Sur les allers-retours de deux mascottes avec compression : médiane **16,7 ms**, p95 **17,7 ms**, fenêtre de 240 intervalles de trame, machine locale. Un relevé GPU pendant le mouvement indique environ **2,10 ms** de maillage et **0,066 ms** de champ ; c’est un échantillon, pas un benchmark statistique. La recette ne contient ni solveur physique ni caustiques. Les buffers temporaires de l’inspecteur sont propres aux tests et libérés après lecture.

Le shader d’allocation de production a aussi été exécuté directement avec trois charges synthétiques :

- 115 200 sommets parents : subdivision ×4, 460 800 réservés, aucun dépassement.
- 460 800 sommets parents : retour uniforme au facteur ×1, aucun dépassement.
- 1 536 768 sommets parents : allocation bornée à 1 179 648, dépassements signalés pour 90 plages ; aucune plage hors tampon.

Le facteur est commun à toutes les briques pour préserver les raccords. `refinementLimited` indique le repli dans les diagnostics. Une scène dépassant même la capacité de base reste en erreur de capacité ; ce cas n’est pas présenté comme un rendu complet.

## Vérifications

- `npm run check` réussi via Portly, job `tmp_9598da79` : tests, TypeScript, build et assets.
- Tests ajoutés : occupation et réutilisation des briques, ordre des passes, absence de travail au repos, suppression des dessins résiduels lors du retour à une scène vide, conservation du plan accepté après une demande trop grande.
- WebGPU réel : jonction entre deux mascottes, jonction avec B, tailles 0,5 et 2, allers-retours avec compression, retour aux deux peaux isolées. Après séparation, lecture GPU : zéro sommet et zéro plage sur la surface commune.
- Application complète : ajout d’une mascotte dans JELLY, pont réel avec la lettre Y, 160 briques, rendu commun sans peau isolée, ombres et caustiques, aucune erreur console. Le mode automatique utilisait alors des caustiques de 256 px : ce contrôle ne prouve pas 60 Hz avec les caustiques forcées à 1 024 px. Captures et diagnostics : `subdivision-app.png`, `subdivision-app-metrics.json`.
- La subdivision garde la topologie du maillage initial : elle ne recrée pas un détail plus petit que la grille, ne remplace pas un maillage adaptatif et ne garantit pas tous les cas topologiques possibles.

Preuves locales : `artifacts/audit-2026-09-25/subdivision-check.log`, `subdivision-capacity.json`, `subdivision-metrics.json`, `subdivision-half.png`, `subdivision-letter.png`, `subdivision-final.png`.
