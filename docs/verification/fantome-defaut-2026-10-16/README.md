# Petit fantôme par défaut — 16 octobre 2026

## Implémenté

Le personnage par défaut est le **petit fantôme** :

- première ouverture : fantôme bleu à côté de JELLY ;
- menu Ajouter : choix et illustration initialisés sur Petit fantôme ;
- panneau Mascotte sans personnage : ajout d’un fantôme ;
- présentations Mascotte et Duo : personnages fantômes.

Les choix explicites, dont Goutte, restent disponibles. L’interface écrit la forme choisie explicitement dans les nouvelles commandes. Le décodage des compositions et l’interprétation des anciennes commandes sans forme ne changent pas : l’absence de forme continue de désigner l’ancienne goutte. Les compositions déjà enregistrées conservent leur personnage.

## Vérifié dans le navigateur

Portly `tmp_cc994593`, recette `review-default-ghost.mjs` sur le serveur géré 5273 : première ouverture avec un personnage contrôlable, menu Ajouter initialisé sur ghost avec le bon portrait, insertion réelle d’un fantôme, changement vers Goutte puis Annuler revenant au fantôme, présentation Mascotte en fantôme. Aucune erreur JavaScript. Les [captures locales](local/) ont été inspectées.

## Testé sur CPU

Portly `tmp_13b2764b` : contrats de l’application et de l’accueil, barre d’outils, panneau Mascotte et son undo, scènes, sérialisation/restauration des mascottes, commandes de relecture. Tous passent. Build TypeScript/Vite et validation des assets compilés verts, asset `index-DhuP92ok.js`.
