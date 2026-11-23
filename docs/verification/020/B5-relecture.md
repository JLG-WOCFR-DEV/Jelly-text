# B5 — ciel et météo : note de relecture

Auteur : Opus (Claude Opus 5.5), branche `opus/020-b5`, empilée sur `opus/020-b4` (`892f715`), 19 novembre 2026. Relecteur attendu : Codex Astra.

## Ce que fait le lot

### Le ciel du village, par heure et par saison

- **Par saison**, de jour : l'horizon prend la couleur de la saison (fleur de fraise, bleu d'été, ambre de praliné, givre) ; au-dessus, une teinte plus profonde.
- **Par heure** : à l'aube et au crépuscule, un lilas de crépuscule au-dessus de l'horizon ; la nuit, un bleu d'encre.
- **Par temps** : pluie et neige grisent le ciel.
- Le ciel est un dégradé (`scene.backgroundNode`), de l'horizon vers le haut de l'image. Grâce à la courbure (B2), c'est en haut de l'image qu'il se voit.
- Hors du village (éditeur, salon), le ciel reste celui du décor.

### La météo sur toute l'île

- Avant, les gouttes tombaient sur un rectangle fixe de 2,4 × 1,65 m au-dessus de la ville : l'île n'en recevait pas.
- Maintenant, 420 flocons remplissent un carré de 1,8 m qui suit le point que regarde la caméra. Chaque flocon garde sa place dans le monde quand le carré se déplace (il fait le tour du carré) : marcher n'entraîne pas la pluie.
- Chacun tombe jusqu'au sol qui est sous lui (`groundHeight` de B4) : ville, prairie, plateau, plage.
- **Pluie de vermicelles** : six couleurs de nonpareilles.
- **Neige de sucre** les jours de pluie de la saison du givre : cristaux à facettes bleutées, plus lents, qui oscillent. Ils se lisent sur le sol blanc de l'hiver, pas seulement sur la mer.
- Toujours rien sous « Mouvement réduit » ni en qualité éco (`rainEnabled`, inchangé).

## Trois défauts trouvés en chemin

1. **Le brouillard ne changeait jamais de couleur.** `environment.ts` créait un nouvel objet `Fog` à chaque heure ; three construit le brouillard de chaque matière à partir du premier objet vu, et gardait donc la couleur du premier ciel. Il y a désormais un seul brouillard, modifié en place.
2. **Un mur crème à l'horizon.** Le fond marin était un disque de 14,4 m datant de la mini-ville. Dans le monde courbé, sa partie lointaine se voyait en haut de l'image, là où devrait être le ciel : crème le jour, gris la nuit (119, 116, 119). Il est maintenant borné à l'île plus la largeur d'un plateau de plage, et s'assombrit au large en rose profond de sirop. La mer se voit jusqu'à l'horizon, et le ciel au-dessus.
3. **Erreur de validation WebGPU.** La passe des caustiques dessine la scène dans une cible à deux sorties ; le fond en nœud s'y dessinait avec une seule sortie. La passe met désormais `backgroundNode` de côté, comme elle le faisait déjà pour `background` et `fog`.

## Ce que les preuves établissent

### Test CPU : `scripts/verify-weather.ts`, 23 assertions

- Rien un jour clair ; pluie de vermicelles un jour de pluie d'automne ; neige un jour de pluie d'hiver ; rien en éco ni sous mouvement réduit.
- Où que regarde la caméra (ville, plage ouest, coin est, sud), tous les flocons sont dans le carré, le milieu de la vue en a sa part, et chacun tombe au-dessus de son propre sol.
- Un pas de 5 cm laisse plus de 90 % des flocons à leur place.
- La neige tombe plus de trois fois plus lentement que la pluie ; les vermicelles ont au moins cinq couleurs.
- Quatre saisons, quatre ciels.

### Recette : `scripts/review-village-sky.mjs` (ajoutée au jeu `village`)

Depuis la plage nord, face à la mer, sur la page du jeu :

| Mesure (bande de ciel en haut de l'image) | Résultat |
| --- | --- |
| 6 h 30, 12 h, 18 h 30, 23 h | écarts à midi : aube 30,8, crépuscule 26,7, nuit 259,5 (sur 255 × √3) |
| La nuit | (9, 28, 71) : bleu d'encre |
| Midi aux quatre saisons | écarts deux à deux de 8,4 (été / hiver) à 43,9 |
| Pluie, neige et temps clair sur la plage | la météo est annoncée (`dataset.weather`) ; le sable change entre deux instants sous la pluie et la neige, pas par temps clair |

Images regardées : les quatre heures (le mur crème a disparu, la mer va jusqu'à l'horizon), les quatre saisons, la pluie de vermicelles et la neige de sucre sur la plage.

### Suite et cadence

Le 19 novembre, machine enfin calme (charge moyenne autour de 10) :

- `npm run check` : vert (126 tests CPU dont `verify-weather`, build, `verify-dist`).
- `--set village` : **33 recettes sur 33**, au premier passage, GPU de 62 à 70 %.
- **Cadence, GPU à 3 % au lancement** (`--set performance`) : 9 mesures sur 9 sous le budget de 20 ms, médiane 16,7 ms, 95e centile de 18,2 à 18,7 ms. La mesure porte sur cette branche, qui contient B1 à B5 ; elle se fait dans l'éditeur, où ni la coupe, ni la courbure, ni le ciel du village ne jouent. La cadence en jeu reste non mesurée.

## Ce qui n'est pas couvert

- **La bande de ciel est mince** : environ 50 px en haut de l'image, en partie sous le bandeau. Le cadrage de B1 et la courbure de B2 décident de sa hauteur ; je ne les ai pas changés.
- **L'été et l'hiver ont des ciels de midi proches** (écart 8,4, juste au-dessus du seuil de 8). Les sols, eux, diffèrent nettement.
- **La pluie ne mouille pas le sol** et ne fait pas de ronds dans l'eau ; la neige ne tient pas au sol.
- **Les parapluies des habitants** restent en ville et disparaissent par temps de neige.
- **Le jeu de la lumière par temps de pluie** (soleil voilé) n'est pas changé : seul le ciel grisaille.
- Le fond marin borné laisse voir le fond de scène sous la mer au-delà de 0,45 m du rivage ; il est sombre et rose, comme le large.

## Hors de ma zone, déclaré

- `scripts/review-village-sky.mjs` (nouveau) et une entrée dans `scripts/run-recettes.mjs` : zone de Codex.
- `scripts/tests.json` : une entrée.

`src/runtime/village-session.ts` n'est pas touché : la météo suit la caméra par un appel du runtime.

## Questions au relecteur

1. Les couleurs de saison du ciel sont-elles justes, notamment l'été et l'hiver, proches ?
2. La densité de la pluie (420 vermicelles sur 1,8 m) : assez, trop ?
3. Le fond marin borné à l'île : vois-tu un endroit où son bord se remarque ?
