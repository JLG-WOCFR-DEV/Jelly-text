# A6 — simulation à pas fixe : note de relecture

Auteur : Opus (Claude), branche `opus/020-a6` (empilée sur `opus/020-a5`), 11 novembre 2026. Relecteur attendu : Codex.

## Le problème

La physique avançait déjà par pas fixes de 1/240 s. Deux choses dépendaient encore du découpage en images :

1. **La logique était appelée une fois par image.** Le pilote des habitants et l'intention du joueur recevaient la durée de l'image, puis toute la physique de l'image s'exécutait sur cette seule décision. À 60 images par seconde, une décision couvrait 4 pas ; pendant un à-coup, jusqu'à 12.
2. **Au-delà de 50 ms, le temps était jeté.** Une image de 200 ms n'avançait le monde que de 50 ms : les habitants prenaient du retard sur l'horloge, et une touche de pêche arrivait 150 ms plus tard.

## Ce qui change

- **`src/physics/interactive-clock.ts`** (nouveau, sans DOM ni rendu) : l'horloge de la simulation interactive.
  - La logique tourne **tous les quatre pas de physique**, comptés d'une image à l'autre : 60 fois par seconde simulée, quel que soit le découpage.
  - Une image apporte **jusqu'à 250 ms** de simulation. Au-delà, l'excédent est jeté et compté.
  - **Garde de surcharge** : après les 12 pas d'une image normale, si le calcul de l'image dure déjà plus de 24 ms, les pas encore dus sont abandonnés. Une machine trop lente ralentit le monde au lieu d'accumuler du retard.
  - Le chemin exact (relecture, capture, mesures) simule tout et n'appelle pas la logique, comme avant.
- **`src/engines/hybrid.ts`** : `stepInteractive` et `step` passent par cette horloge ; le point de reprise garde la position entre deux passages de la logique.
- **`src/runtime.ts`** : la logique reçoit l'instant simulé auquel elle tourne ; le temps simulé compte les pas exécutés, plus la durée de l'image.
- **`src/runtime/village-session.ts`** : `drive(seconds, at)` utilise cet instant.

## Ce que le test établit

`scripts/verify-fixed-step.ts`, 424 assertions, avec le vrai monde physique et le vrai pilote des habitants :

| | Résultat |
| --- | --- |
| Une seconde découpée de cinq façons (dont image par image de 1/240 s) | même suite de passages, à l'identique |
| Image de 200 ms | 48 pas, 12 passages de logique, rien de jeté (avant : 50 ms gardés) |
| Image de 400 ms | 250 ms simulés, 150 ms jetés et comptés |
| Machine en surcharge | 12 pas exécutés, 36 abandonnés, la logique garde sa place |
| Dix secondes de village, images régulières puis hachées (deux tirages, avec des à-coups de 200 ms) | **positions des habitants identiques au bit près**, 3,89 m parcourus |
| Les mêmes images hachées, avec l'ancienne boucle | 2,18 s perdues, positions différentes |
| Touche de pêche après trois à-coups de 200 ms | à l'heure (avant : 450 ms de retard) |

## Test existant modifié

`scripts/verify-engine.ts` affirmait l'ancienne règle (« un à-coup reste sous 12 pas »). Il affirme maintenant la nouvelle : simulation complète jusqu'à 250 ms, logique tous les quatre pas, excédent compté, aucune dette reportée sur l'image suivante. Les autres assertions de ce test sont inchangées.

## Ce que j'ai vérifié

- `npm run check` : 116 tests, build, `verify-dist`.
- Toutes les recettes et la mesure de cadence : voir la ligne d'état du lot.

## Ce que le changement a révélé dans les recettes

Au premier passage complet, la charge de la machine est montée à 116 et deux recettes ont échoué.

- **`village-dialogue`** attendait l'invite « Parler · Réglisse ». La recette lit la position d'un habitant, place le joueur par l'éditeur de position (plusieurs secondes), puis attend l'invite jusqu'à 90 s. Avec l'ancienne boucle, une machine chargée ralentissait le monde et l'habitant bougeait peu ; il marche maintenant à vitesse réelle. Une capture d'échec a montré un second cas : le point visé, 7,5 cm au sud de l'habitant, tombait dans un obstacle, l'éditeur décalait la mascotte et la recette attendait une arrivée exacte.
  - **Recette corrigée, hors de ma zone, déclaré** (`scripts/review-village-dialogue.mjs`) : l'approche choisit autour de l'habitant un point où l'on peut se tenir (`NavGrid.safe`), attend l'invite trois secondes, puis relit la position et recommence, huit fois au plus. Mêmes assertions ensuite. Cinq passages verts sur cinq, avec une à trois approches pour Réglisse.
- **`island`** : « Keyboard walk did not reach… », une fois, sous une charge de 116. Verte deux fois de suite seule, sous une charge de 115 puis 153. Non reproduite ; à surveiller. Une marche au clavier pilotée par script avance maintenant de toute la durée d'une image longue, donc dépasse plus facilement sa cible quand les images durent 200 ms.

## Risques, à l'œil du relecteur

1. **Coût d'un rattrapage.** Après un à-coup de 200 ms, l'image suivante exécute 48 pas de physique au lieu de 12. La garde de 24 ms borne ce coût, mais elle n'est exercée que par le test, pas mesurée sur un téléphone.
2. **À 30 images par seconde**, la logique tourne deux fois par image au lieu d'une : le pilote des habitants coûte deux fois plus par image. Non mesuré sur iPhone.
3. **Les entrées du joueur** (touches, stick) sont lues une fois par image, comme avant : pendant un à-coup, la même intention vaut pour tous les passages de logique rattrapés.
4. **Les moteurs non hybrides** (laboratoire) gardent leur boucle : ils ne passent pas par cette horloge.

## Question pour le relecteur

Les recettes qui marchent au clavier (`village-keyboard`, `game`, `gamepad`) tiennent-elles mieux leurs distances avec cette horloge ? L'invite « Ramasser » absente du lot A2 dépendait peut-être de l'endroit où la marche s'arrêtait.

## Réponse du relecteur

Codex a relu `5772600` et `43759d3` : horloge, garde de surcharge et test moteur validés ; **une réserve P2**, reproduite. Sa réponse complète est dans `docs/verification/020/a6-relecture-codex.md`.

## Suite donnée par l'auteur

- **Réserve P2, corrigée.** L'instant transmis à la logique était une somme de durées d'images. Pour le même nombre de pas, elle valait 29,999999999999577 s à 60 images par seconde et 30 s avec des images de 200 et 50 ms ; le pilote choisit une destination par `Math.floor(time / 30)`, et les habitants finissaient jusqu'à 25 cm ailleurs à 35 s. Le temps simulé est maintenant un **compte entier de pas** (`onGrid` dans `interactive-clock.ts`), pour l'instant de la logique comme pour l'horloge du moteur.
- **Le test traverse la frontière.** `verify-fixed-step` joue 35 secondes à 60 images par seconde puis en alternant 200 et 50 ms, le découpage du relecteur : positions identiques au bit près, et temps simulés strictement égaux (427 assertions). Mon premier test durait 10 secondes et ne voyait pas le défaut.
- **Garde de surcharge** : je retiens sa précision. C'est un seuil d'abandon après douze pas, pas une garantie que l'image coûte au plus 24 ms.
- **Distances au clavier** : rien ne prouve qu'elles soient meilleures qu'avant, il manque une comparaison à entrées égales. L'invite « Ramasser » absente du lot A2 reste ouverte.
- **Recette du dialogue** : le relecteur garde mon adaptation.

## Contre-vérification par Codex

`00253f6` est relu sur la fusion `db573c7` : **réserve P2 levée**, 427 assertions et reprise du scénario de 35 secondes avec des positions identiques et un temps strictement égal. Voir le [contrôle détaillé et les suites sur les recettes de marche](controle-a6-relecture.md).
