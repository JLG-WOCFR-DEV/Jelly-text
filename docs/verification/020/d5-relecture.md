# D5 · Note de l’île

Branche `codex/020-d5`, partie de `f47f1b5`. Relecture demandée à Astra.

Calisson propose « Note de l’île » dans ses réponses. Quand il est chez lui, le premier voisin présent à qui l’on peut parler prend le relais, y compris en qualité Eco. La note utilise la bulle ancrée de C4, avec sa lecture accessible et le babil de C5. « Retour à la conversation » réaffiche la phrase en cours. Consulter la note ne dépense ni objet, ni réplique, ni amitié.

`src/ui/island-note.ts` tire le conseil de la sauvegarde active au moment où le joueur le demande. La priorité va au cadeau en attente, puis au fossile à identifier, à l’espèce que la Bonbonthèque n’a pas encore reçue, au jardin, et au courrier non lu. Le conseil de jardin requiert une plante à arroser, un arrosoir et un jour sans pluie. Les derniers conseils tiennent compte de l’amitié du voisin et des poches. Les conseils réutilisent la capacité réelle des poches et les règles des dons. La consultation n’ajoute aucun champ de sauvegarde.

## Vérifications

- Les deux vérifications TypeScript et les **114 tests CPU** passent sur Portly. La garde d’architecture autorise précisément le nouveau module d’interface `island-note.ts`. C’est le seul fichier hors zone modifié, en plus du raccord réservé dans `village-session.ts`.
- `village-island-note` passe seule sur 5274 avec un GPU à 65 % au départ. Elle couvre 15 cas de sauvegarde, dont les fossiles identifiés, les dons déjà réalisés, la pluie, l’absence d’arrosoir, les poches pleines et un ancien format de sauvegarde. Dans le jeu, Calisson ouvre la note au clavier. Le conseil d’apporter une luciole change sitôt qu’elle a été offerte. Guimauve prend le relais en Eco à 320 px, au toucher et en mouvement réduit. Le texte complet apparaît dans l’arbre d’accessibilité et les deux réponses tactiles ont des cibles d’au moins 44 px. Les trois captures ont été regardées. Aucune erreur JavaScript ou de rendu signalée.
- Le jeu `--set village` donne **30 recettes vertes sur 31 au premier essai**, GPU de 0 à 84 % au lancement, aucune erreur JavaScript ou de rendu. `village-hand` est rouge. Après rechargement, la sauvegarde et le rendu confirment l’arrosoir en main. Le clic sur « Outils » expire à 90 s alors que la roue est affichée. La capture montre l’outil sélectionné et le diagnostic confirme une page visible, focalisée et animée. GPU 83 % au lancement. La recette passe rejouée seule à 68 %, avec les mêmes assertions.

Le haut de la bulle recouvre légèrement le bas du bandeau dans deux captures. Ce défaut d’ancrage de C4 est déjà signalé et traité sur la branche C7. Le lot D5 part de `f47f1b5`, qui précède ce correctif.

Rapports locaux dans `artifacts/020/d5-verification/`. Cadence non mesurée pour ce lot.

## Points à relire

1. La priorité des conseils et la preuve que chaque mention est étayée par la sauvegarde.
2. La désignation du voisin remplaçant avec Calisson absent, et le retour sans consommer une autre réplique.
3. La navigation du dialogue au clavier, le texte accessible, et les deux réponses au toucher à 320 px.
