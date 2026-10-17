# 011 — Feuille de route : du jouet au jeu de salon

17 octobre 2026. État de départ : branche `codex/grok-g10-a11y`, poussée sur GitHub.

## Où on en est

La matière, la physique et la mascotte sont au niveau. Les journées du 16 et du 17 octobre ont rendu l'app **jouable d'emblée** :
- geste Toucher unique, clavier qui incarne la mascotte ;
- mobilier sautable, bassin au salon ;
- barre mobile, réglages sans jargon ;
- indices au bon moment, sept défis ;
- chimère (greffe, collisions, sauvegarde) ;
- menus en verre liquide, vidéo WebM.

Les recettes sont listées dans `docs/verification/*-2026-10-1{6,7}`.

Ce qui manque pour passer du jouet au **jeu de salon** qu'on montre et qu'on partage :

1. **Le téléphone** : la croix directionnelle est un pis-aller, et rien n'a été mesuré sur un appareil réel.
2. **Le partage** : on peut filmer, mais pas encore partager d'un geste, ni envoyer une composition par lien.
3. **La progression** : sept défis, puis plus rien ; aucune célébration finale ; le bassin n'a pas de défis propres.
4. **L'accessibilité** : les défis et les greffes ne sont pas annoncés aux lecteurs d'écran, et le clic droit n'a pas d'équivalent au clavier.
5. **La dette** : `src/runtime.ts` a repris du poids (indices, défis, chimère, vidéo).

## Répartition

**Règle du propriétaire** : Claude fait le plus dur, Codex le reste, sur un plan détaillé.

| Axe | Travail | Qui | État |
| --- | --- | --- | --- |
| Chimère | Greffe enregistrée dans la composition (schéma, commande `syncGrafts`, annulation, relecture, rechargement) | Claude | **Fait** le 17 octobre, [recette](../docs/verification/video-chimere-2026-10-17/README.md) |
| Partage | Vidéo WebM du canevas en direct, pastille d'enregistrement | Claude | **Fait** le 17 octobre, même recette |
| Accessibilité | Annonces vocales, couleurs au clavier, focus lisible sur le verre | Codex | [Plan 012](012-codex-partage-mobile-defis.md), lot 0 |
| Partage | Aperçu, Télécharger et Partager (feuille de partage native) pour la vidéo et le PNG | Codex | Plan 012, lot 1 |
| Téléphone | Joystick analogique tactile, course au bord du stick, vibration discrète | Codex | Plan 012, lot 2 |
| Progression | Défis du bassin et célébration « tous les défis » | Codex | Plan 012, lot 3 |
| Téléphone | Verre allégé quand le rendu peine (qualité Éco ou cadence basse) | Codex | Plan 012, lot 4 |
| Partage | Lien de composition (`#scene=`, compressé, validé, confirmation avant ouverture) | Codex | Plan 012, lot 5 |
| Dette | Sortir indices, défis et chimère de `runtime.ts`, sans changer le comportement | Codex | Plan 012, lot 6 |
| Chimère | Une partie greffée se pose sur le dessus des meubles (support vertical d'un corps composé) | Claude | Plus tard : demande de toucher au solveur de supports |
| Chimère | Deux mascottes qui fusionnent en gardant deux visages (« le bonbon » de Duo) | Claude | **Fait** le 17 octobre sur décision du propriétaire, [recette](../docs/verification/duo-chimere-2026-10-17/README.md) |
| Téléphone | Mesure sur un vrai téléphone (banc mobile déjà prêt) | Propriétaire | À faire, plan 008 R8 |
| Démo | Republier la démo GPT Sites avec ces nouveautés | Propriétaire, puis Claude | Sur autorisation explicite |

## Ordre conseillé

1. **Plan 012, lots 0 à 2** : accessibilité, partage, joystick. Ils rendent l'app montrable sur téléphone.
2. **Mesure réelle sur téléphone** par le propriétaire (banc « Mesures » en mode développeur). Le lot 4 s'ajuste ensuite d'après les chiffres.
3. **Plan 012, lots 3 à 6.**
4. **Claude** : greffe sur le dessus des meubles ; fusion de deux mascottes si le propriétaire la veut.

## Critères de réussite de la feuille de route

- Sur un téléphone de milieu de gamme, à 30 i/s ou plus : on peut promener la mascotte au pouce, monter sur le canapé, plonger, devenir une chimère, filmer et partager la vidéo sans jamais ouvrir les réglages.
- Une composition envoyée par lien s'ouvre à l'identique chez quelqu'un d'autre, chimère comprise.
- Aucune régression : `npm run check` reste vert, et les recettes du 16 et du 17 octobre repassent.
