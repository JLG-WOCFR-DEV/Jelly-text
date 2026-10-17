# Jouer d’abord : un geste Toucher, le clavier qui incarne — 17 octobre 2026

## Implémenté

- **Toucher remplace Déplacer et Malaxer.** `PlayInput.onGrabBegin` reçoit `precise`. Il vaut vrai après un appui immobile de `LONG_PRESS_MS` (380 ms, `data-gesture="lift"`, curseur `move`) ou avec Alt. Le runtime choisit le chemin à l’admission : poser (pause physique, « Déplacer un objet ») pour un obstacle, une scène en pause, un appui long ou Alt ; sinon attraper, étirer et lancer (« Attraper la gelée »). Le mode `deform` reste dans l’API pour les clips et les tests, mais disparaît de la barre et du panneau Mascotte.
- **Le clavier fait jouer tout de suite.** Hors Incarner, une direction (flèches, ZQSD, WASD) appelle `onExploreKey`. Le runtime incarne la mascotte sélectionnée, sinon la première, et reprend la lecture si elle était en pause ; la touche continue d’agir. `movementKeyOwned` laisse leurs flèches aux champs, curseurs, menus, listes, onglets et dialogues, mais pas aux boutons de la barre. Espace fait toujours rebondir hors Incarner.
- **Toucher une forme pendant Incarner** (`onExploreTouch`) revient à Toucher et commence le geste sur la forme.
- **Barre d’outils.** Toucher (main) et Incarner (icône mascotte) libellés, Rebondir avec une nouvelle icône et le rappel « Espace ». Le bandeau qui répétait l’aide à l’entrée en Incarner est supprimé.
- **Panneau Incarner.** Sur ordinateur (`not all and (any-pointer: coarse)`) : une ligne de rappel et Terminer. Avec un écran tactile : la croix et Courir/Sauter (Courir a l’aspect d’un bouton), avec des consignes tactiles.
- **Accueil.** Jouer, Toucher et Ajouter, avec une variante tactile.

## Vérifié dans le navigateur

`scripts/review-play-first.mjs`, Chrome avec WebGPU, Portly `Jelly Text/dev` :

1. `01-accueil` : accueil compact, pas d’outil Malaxer.
2. `02-glisser-lancer` : un glisser rapide sur une lettre donne « Annuler : Attraper la gelée ».
3. `03-appui-long-deplacer` : un appui de 520 ms affiche `lift`, puis le glisser donne « Annuler : Déplacer un objet ».
4. `04-fleche-sans-clic` : après un clic sur le fond, ArrowUp maintenue 1,1 s fait passer en Incarner et marcher la mascotte. Le panneau mesure 62 px de haut, sans croix. Toucher ensuite une forme revient à `move`.
5. `05-mobile-commandes` : 390 × 844 tactile, croix visible, aucun défilement horizontal de la page.

`scripts/review-salon-basin.mjs` repasse aussi. Aucune erreur JavaScript.

## Testé sur CPU

`verify-input.ts` (entrée par flèche, bouton focalisé, champ, curseur, Espace, absence de mascotte, sortie par toucher, appui long, Alt, état `lift` avant mouvement), `verify-ui-toolbar.ts`, `verify-ui-help.ts`, `verify-ui-mascot.ts`, puis `npm run check`.

## Limite connue

Sur téléphone, la rangée d’outils de la barre défile encore horizontalement (antérieur à ce lot) : voir le plan 010.
