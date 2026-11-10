# A4, lot 10 — mesure de sortie de la phase 3 : note de relecture

Auteur : Opus (Claude), branche `opus/020-a4`, 10 novembre 2026. Relecteur attendu : Codex.

## Ce qui change

Un seul fichier de code : `scripts/verify-phase3-year.ts`, ajouté à `scripts/tests.json`. Aucune règle du jeu n'est modifiée.

Le script joue une année sans rendu, sur l'île réelle et avec les règles du jeu :

- chaque matin, le joueur ramasse les trouvailles du jour, fabrique à l'atelier les outils qui manquent, frappe les neuf rochers, déterre le trésor et les quatre fossiles ;
- il sort trois heures, choisies là où le plus d'espèces manquantes du mois sont dehors, avec cinq lancers et cinq coups de filet par heure ;
- pour la pêche, il ne voit que le lieu et la taille de l'ombre, pas le poisson ; les insectes, eux, se voient ;
- après chaque sortie, il fait expertiser, donne au musée ce qui manque et vend le reste, en gardant une pile de chaque ingrédient.

Les chiffres de l'année sont dans `docs/verification/020/phase3-annee.json`.

## Ce que la mesure dit

| | Résultat |
| --- | --- |
| Musée complet (91 espèces) | 2 septembre |
| Galerie des fossiles | 24 février |
| Serre des insectes | 1er septembre |
| Aquarium | 2 septembre |
| Espèces exposées au 1er de chaque mois | 5, 41, 53, 60, 65, 74, 82, 86, 90, 91, 91, 91 |
| Prises de l'année | 4 986 poissons, 5 475 insectes, 1 404 fossiles, 474 rebuts |
| Outils cassés | 182 cannes, 182 filets, 104 pelles |
| Jours sans outil | un jour sans canne et un sans pelle (le premier jour) ; jamais plus d'un jour de suite |
| Pépites gagnées | 1 122 657, dont 38 360 des rochers dorés |

## Ce que la mesure révèle, sans que ce lot le corrige

1. **L'économie n'a pas de dépense à sa mesure.** Ce joueur gagne environ 3 000 pépites par jour ; l'objet le plus cher de la boutique en coûte 950. Les fossiles seuls rapportent autour de 760 pépites par jour. Les prix des agrandissements de la maison (E3), des ponts et des rampes (D4) devront se régler sur ce revenu mesuré, pas sur les prix actuels de la boutique.
2. **Une canne ou un filet dure deux jours** à ce rythme, soit 183 fabrications de chaque dans l'année. Les rochers fournissent assez de sucre et de berlingots pour suivre. À juger en jeu réel : est-ce un rituel agréable ou une corvée ?
3. **Le musée se remplit vite au début** (41 espèces fin janvier), puis attend les saisons : les dernières espèces n'arrivent qu'en septembre.

## Ce que j'ai vérifié

- Types, puis `npm test` : 106 tests verts, celui-ci compris (26 s de calcul).
- Le jeu `village` complet : voir la ligne d'état du lot.

## Limites de la mesure

- Le joueur scripté ne rate jamais un ferrage et ne se trompe jamais de chemin : c'est une borne haute de ce qu'un joueur assidu obtient, pas un joueur moyen.
- Il ne jardine pas, ne secoue pas les arbres et ne parle à personne : le jardin et le verger ont leurs propres années simulées (`verify-garden`, `verify-orchard`).

## Réponse du relecteur

Codex a relu le commit `da1f316` et rejoué l'année : mêmes chiffres, avis favorable. Sa réponse complète est dans `docs/verification/020/a4-lot10-relecture-codex.md`.

## Limites ajoutées après relecture

- Les trois « heures » sont trois créneaux de la table, pas un temps de jeu chronométré : la mesure ne prouve ni les temps de trajet, ni qu'un personnage placé sur l'île atteint chaque prise.
- Les jours sans outil sont relevés le matin, après le ramassage et un passage à l'atelier. « Un jour sans canne » décrit ce contrôle du matin, pas chaque instant de la journée.
- Vendre, donner et faire expertiser n'ont ni horaire ni trajet dans cette simulation.
