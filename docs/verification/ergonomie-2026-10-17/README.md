# Ergonomie grand public (plan 010) et couleurs au clic droit — 17 octobre 2026

Exécuté par Claude à la place de Codex, à la demande du propriétaire. Les quatre lots du [plan 010](../../../plans/010-ergonomie-codex.md) sont livrés, plus le menu de couleurs au clic droit.

## Implémenté

- **Lot 0, barre mobile.** À ≤ 800 px, le rail garde Annuler, Rétablir, Toucher, Incarner et Pause, plus un menu **Plus** (`tool-more`, `mountMenu`). Ce menu contient Rebondir, Tout cadrer, Revenir au départ (seulement en Incarner), Aide et Réglages, et Rétablir sous 360 px. Chaque entrée clique le bouton d’origine, qui reste dans le DOM. Le rail ne défile plus. Sous 480 px, Toucher et Incarner passent en icônes de 44 px.
- **Clic droit (ordinateur).** `PlayInput.onContextPick` lance un rayon sur les formes et les obstacles. Le runtime sélectionne l’objet, puis `src/ui/color-menu.ts` ouvre les huit couleurs au pointeur (`role="menu"`, flèches, Échap, clic extérieur) et applique `setColor`, qui s’annule. Un appui long tactile qui déclenche `contextmenu` reste au déplacement précis.
- **Lot 1, réglages grand public.** `src/services/dev-mode.ts` (`jelly-dev-v1`, `?dev=1` et `?dev=0`). En mode joueur, Mesures et Debug disparaissent de la navigation ; le panneau « Décor » (ex-Lumière) n’offre que la Qualité ; les scènes de test sont absentes ; l’aide n’a plus d’entrées Hybride ni Laboratoire. Une scène en laboratoire propose « Revenir au moteur standard ». L’interrupteur se trouve en bas de l’aide complète ; si le stockage est bloqué, il le signale au lieu de recharger.
- **Lot 2, indices.** `src/services/coach.ts` contient la logique pure (horloge et stockage injectés, `jelly-coach-v1`) ; `src/ui/coach-bubble.ts` affiche la bulle (`role="status"`, 5 s, Échap, prochaine touche ou prochain geste). Six indices sont prévus, chacun montré une fois ; 20 s minimum les séparent, et aucun n’apparaît pendant un geste, une opération, une relecture, avec un panneau ouvert, l’aide ou le menu de couleurs. Les signaux du runtime passent tous par `liveCompanion()`. Préférence **Mascotte → Indices**. Les lignes d’aide « Mobilier » et « Bassin au salon » sont devenues des indices.
- **Lot 3, défis du salon.** `src/services/challenges.ts` : `ChallengeTracker`, déterministe sur l’horloge de simulation, et `ChallengeLog` (`jelly-challenges-v1`). La carte vit dans le panneau Mascotte, avec un compteur, une coche par défi, des boutons « Aller au salon » et « Ajouter le bassin », et « Recommencer les défis » après confirmation. Un défi réussi affiche un toast et la mascotte réagit comme à une caresse (`moods.stimulate` `tickle`). Seule la mascotte incarnée, en direct, valide un défi, et jamais en pause.
- **Physique, retouche minimale.** Le bond automatique accepte désormais une marche de 4 mm (`MIN_STEP`) au lieu de 12 mm : le dossier dépasse les coussins de 1,15 cm, et la mascotte restait coincée dessous.

## Vérifié dans le navigateur

`scripts/review-ergonomie.mjs`, Chrome avec WebGPU, Portly `Jelly Text/dev` :

- `01-barre-{320,360,390,414,600,1280}` : `scrollWidth == clientWidth` du rail à chaque largeur, aucun défilement de page, aucun bouton visible sous 44 px. `02-menu-plus-390` : Plus → Réglages ouvre le panneau.
- `03-clic-droit-couleurs` : « Couleur · J » au pointeur. `04-couleur-appliquee` : fraise appliquée, « Annuler : Changer la couleur ». Échap ferme.
- `05-reglages-joueur` : balayage du texte visible et des noms accessibles après Décor, Scènes et Mascotte : aucun de GPU, hybride, laboratoire, « Profil du », Debug, Mesures. `06-reglages-dev` : `?dev=1` rend Debug.
- `07-indice-fleches` : après 7 s immobile, « Flèches ou ZQSD : elle marche. »
- `08-defi-canape` : ArrowUp 1,7 s, la mascotte est sur l’assise, « Défi réussi · Monter sur le canapé ». `09-carte-defis` : « 1 / 6 ». Après rechargement, l’indice vu est mémorisé.

Aucune erreur JavaScript. Pas d’essai sur un vrai téléphone.

## Testé sur CPU

`verify-dev-mode` (9), `verify-coach` (24), `verify-challenges` (avec la vraie physique : assise, dossier, table, haut du mur, plongeon depuis l’assise mais pas depuis le sol, répétabilité), `verify-ui-toolbar` (menu Plus), `verify-ui-help` (interrupteur, aide joueur), `verify-input` (clic droit), puis `npm run check`.

## Limites

- Les défis et indices tiennent par navigateur, pas par composition ni par compte.
- Le menu de couleurs ne propose pas la matière (souplesse…) : elle reste dans Réglages → Matière.
