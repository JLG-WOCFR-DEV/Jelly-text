# G18 — Recette de livraison

28 septembre 2026. Branche `codex/grok-g10-a11y`, HEAD `573d358`. Chrome 153.0.8010.54, headless, profil temporaire, DPR 1. Serveur réutilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`. Moteur de départ hybride. Aucun fichier de production modifié. Pas de commit.

Les chiffres viennent du canevas (`dataset.bodyCount`, `dataset.engine`), pas d’un test MiniDOM. Portly `tmp_1a40813f`, exit 0. Captures : `artifacts/g18-livraison/`.

| Scénario | Attendu | Observé |
| --- | --- | --- |
| Saisie rapide | `JELLY` puis `AAAA`, 20 ms entre les lettres | 6 objets, puis 11, puis 15 |
| Suppression | Une lettre en moins, sans vider la scène | 15 puis 14. Bouton « Supprimer » du studio |
| pointercancel | Le curseur Souplesse revient en arrière | 0,60 → aperçu 0,12 → 0,60 |
| Curseur et Échap | À distinguer de pointercancel | Échap laisse l’aperçu à 0,91. L’historique reste « Annuler : Changer la couleur » |
| Couleur de la sélection | La couleur suit les lettres choisies | Après `AAAA` appliqué : « Couleur de 4 objets », fraise cochée. Les lettres sont roses sur `06-mobile.png` |
| Import invalide | Erreur visible, scène gardée | « Le fichier ne contient pas un JSON valide. » Toujours 5 objets, texte `AAAA` |
| Limite laboratoire | Refus, aucun objet retiré | « Ce moteur accepte au maximum 3 objets. » 5 objets, canevas encore `hybrid` |
| Annulation longue | Déjà prouvée, non rejouée ici | Export d’animation, Portly `tmp_1f76bf53` : Annuler à 69 ms, aucun ZIP, puis un ZIP complet |
| Mobile 390×844 | Pas de débordement ni de feuille sur la scène | `scrollWidth` 390, recouvrement feuille/canevas 0, canevas haut de 186 px, barre haute de 123 px |

## Suite

Le passage ci-dessus laissait deux résidus. Ils sont corrigés ensuite, sans toucher au moteur.

Un refus de laboratoire décoche le brouillon et rend le focus à Hybride. Le message reste visible, avec `role="alert"`. Échap pendant un curseur de matière annule le geste, comme pointercancel.

MiniDOM : `verify-ui-engine` 50 assertions, `verify-ui-material` 22, Portly `tmp_79b371e4`, exit 0. Chrome, Portly `tmp_8d7d5fb1`, exit 0 : Souplesse revient de l’aperçu 0,91 à 0,60, historique « Rien à annuler ». Hybride est coché, Laboratoire ne l’est plus, le canevas reste hybride, six objets. Focus sur `engine-hybrid`. Captures `artifacts/residus-studio-2026-09-28/`.

`npm run check`, Portly `tmp_ed4c7718`, exit 0. Chunk `dist/assets/index-D2k6E4I6.js`, 1 228,80 kB. Avertissement de taille Vite connu.

## Couches

MiniDOM et services simulés des lots précédents ne sont pas rejoués ici. Cette page est une recette navigateur. Pas de mesure GPU nouvelle. L’annulation longue citée est le passage Chrome déjà archivé dans `artifacts/studio-persistance-2026-09-27/animation-cancel/`.

## Hors de cette passe

Téléphone physique. Lecteur d’écran. Ce n’est pas une certification.
