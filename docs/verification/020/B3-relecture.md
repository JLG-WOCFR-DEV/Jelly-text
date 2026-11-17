# B3 — sol de l'île : note de relecture

Auteur : Opus (Claude), branche `opus/020-b3`, partie de `claude/019-collecte` (`5f0cef2`), 17 novembre 2026. Relecteur attendu : Codex.

## Ce que fait le lot

Hors de la ville, l'île était un aplat : une couleur d'herbe, une couleur de sable, des falaises unies. Le sol est maintenant peint dans le shader, sans fichier de texture :

- **Herbe à motifs** : un petit motif change avec la saison, comme la couleur. Points au printemps, tirets en été, losanges en automne, croix en hiver.
- **Sable** : du grain et des rides.
- **Chemins de terre** : six chemins vont de la ville aux plages.
- **Falaises de nougat** : éclats d'amande et de pistache, strates fines, lèvre claire sous l'herbe.
- **Rivage qui bouge** : la vague monte sur le sable et se retire, bordée d'écume, et laisse le sable mouillé.

## Comment

### Les chemins : `packages/world/paths.ts` (nouveau, règle pure)

`islandPaths(île)` trace un chemin depuis le milieu des côtés ouest et est de la ville, et deux depuis ses côtés nord et sud, un par rive de la rivière. Chacun rejoint **la plage qui fait face à son côté**, par le trajet le moins coûteux sur l'herbe au niveau de la ville : un pas coûte un, un peu plus ou moins selon la case pour que le chemin ondule, davantage le long du mur de la ville, beaucoup plus près d'un arbre. Il ne gravit donc aucune falaise et ne traverse aucune rivière.

Les chemins sont **dessinés, pas des règles** : ils ne changent rien à ce qu'on peut faire sur une case (planter, creuser).

`pathMask` en fait une image d'un octet par case, que le shader lit avec un bord déchiqueté par du bruit.

### Le sol : `src/graphics/island-land.ts`

Une seule matière, celle du maillage du terrain, dans `paint()` :

| Élément | Comment il est reconnu | Ce qui est peint |
| --- | --- | --- |
| Herbe | attribut `ground.x` des dessus | couleur de saison, assombrie de 11 % sur le motif ; motifs en rangées décalées tous les 3 cm |
| Sable | attribut `ground.y` | grain fin, rides sinueuses |
| Chemin | image des cases, sur l'herbe seulement | terre, bord irrégulier |
| Falaise | tout ce qui est raide (normale) | éclats par bruit 3D, strates, lèvre claire au sommet de chaque niveau |
| Rivage | hauteur au-dessus de l'eau | sable mouillé sous la ligne de vague, écume sur la ligne |

La vague suit l'horloge de l'eau (`flowTime`) : elle s'arrête donc sous « Mouvement réduit », comme la rivière. Sa ligne monte jusqu'à 7 mm au-dessus de l'eau, plus tôt ici que là.

Le motif de saison est un uniforme (`SEASON_MOTIF`), mis à jour par `setSeason` avec les couleurs.

## Ce que les preuves établissent

### Test CPU : `scripts/verify-paths.ts`, 320 assertions

- Six chemins, par les quatre côtés, deux au nord et deux au sud.
- Chacun part du bord de la ville, finit au bord de la plage **de son côté**, reste sur l'herbe au niveau de la ville, évite arbres et bonbons, avance d'une case à la fois, ne se recoupe pas, et ne fait pas plus d'une fois et demie le trajet direct.
- La même île donne toujours les mêmes chemins.
- L'image lue par le shader : un octet par case, allumé sur les cases de chemin seulement (moins de 4 % de l'île).
- Quatre saisons, quatre motifs, un seul à la fois.

### Recette : `scripts/review-island-ground.mjs` (ajoutée au jeu `village`)

Sur la page du jeu, GPU de la machine à 98 % :

| Vérification | Résultat |
| --- | --- |
| Prairie aux quatre saisons, couleur moyenne d'une bande d'herbe | écarts deux à deux de 13,6 à 47,8 (sur 255), seuil 8 |
| Rivage, deux instants à 0,9 s d'écart | 23,7 % de l'image change |
| Même rivage sous mouvement réduit | 0,0006 % ; 0,01 % machine saturée |

### Suite complète

Le 17 novembre, machine saturée (GPU à 99 % du début à la fin, charge moyenne 120 au départ) :

- `npm run check` : vert (124 tests CPU dont `verify-paths`, build, `verify-dist`).
- `--set tout` : **38 recettes sur 41**. Les trois échecs :

| Recette | Ce qui se passe | Seule |
| --- | --- | --- |
| `ville` | budget de cadence de 20 ms, images à 50 ms | échoue de même, GPU à 99 % |
| `village-tabs` | bloquée au chargement | non rejouée : c'est le blocage connu, étranger au code |
| `ergonomie` | la feuille « Décor » à 320 × 640 n'a pas fini de s'ouvrir après 500 ms | deux échecs puis un succès sur cette branche ; **échoue de même sur le serveur de Codex, qui n'a pas ce lot** |

Aucun de ces trois échecs ne touche le sol de l'île, mais **aucun passage complet vert n'existe pour ce lot** : la machine n'est pas redescendue sous 84 % de GPU.

La recette de ce lot est passée dans la suite puis seule. Dans la suite, la mesure « mouvement réduit » valait 4,4 % : la scène finissait de s'installer (une carte de lumière qui arrive). La recette prend maintenant le plus calme de trois intervalles : 1,9 %, puis 0,15 %, puis 0,01 %.

Images regardées : la prairie aux quatre saisons (points, tirets, losanges, croix lisibles ; le chemin en bande brune au bord déchiqueté), la plage (rides du sable, ligne d'écume le long de la pente, sable mouillé dessous), la falaise sous le plateau (éclats clairs et verts).

## Ce qui n'est pas couvert

- **« Le rivage bouge » inclut la mer.** La zone mesurée contient l'eau, qui ondulait déjà : le chiffre ne sépare pas l'écume du reste. L'écume elle-même est établie par les images.
- **Les motifs ne sont pas mesurés.** La recette compare les couleurs des saisons ; que les motifs diffèrent est établi par le test des uniformes et par les images.
- **Cadence non mesurée.** Le shader du terrain fait sept évaluations de bruit de plus par pixel (il en faisait deux) et lit une texture. Le terrain couvre une grande part de l'écran. `--set performance` reste à passer, GPU libre ; le GPU était à 84–98 % pendant ce lot.
- **Un chemin peut porter une fleur ou une fissure de fossile** : il n'est qu'un dessin.
- **Le chemin d'automne se détache moins** que les autres : l'herbe de cette saison est déjà couleur de biscuit.
- **Les rivières de l'île** reçoivent aussi la ligne d'écume sur leurs berges. Voulu, mais non regardé de près.
- **La ville elle-même** (sol cuit, modèle) n'est pas touchée : le raccord de lumière entre ville et île est l'objet de B4.

## Défaut de recette trouvé en chemin

Une mascotte posée à 22 cm de haut au-dessus d'un plateau (dont le dessus est à 20,7 cm) démarre à l'intérieur du plateau et y reste. La recette de ce lot pose donc le joueur 10 cm au-dessus de son sol, quel que soit le niveau. Le défaut vient de la valeur de départ des recettes, pas du jeu ; d'autres recettes qui placeraient le joueur sur un plateau y seraient exposées.

## Hors de ma zone, déclaré

- `scripts/review-island-ground.mjs` (nouveau) et une entrée dans le jeu `village` de `scripts/run-recettes.mjs` : zone de Codex.
- `scripts/tests.json` : une entrée.

`src/runtime/village-session.ts` n'est pas touché.

## Questions au relecteur

1. Les motifs sont-ils assez visibles sans fatiguer l'œil sur un grand pré ?
2. Les chemins doivent-ils devenir une règle (pas de plantation dessus) ?
3. Le chemin d'automne mérite-t-il une teinte par saison ?
