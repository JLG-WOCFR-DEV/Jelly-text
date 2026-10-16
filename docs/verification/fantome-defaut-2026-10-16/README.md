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

## Publication vérifiée

Version **5** sur [la démo publique](https://jelly-text-playground.jewoc.chatgpt.site/), publiée le 16 octobre à **19 h 51 (Paris)**. Application `ef75d1b69aa44ca73bf89709b2613e36bb2ea883`, source Sites `2789b5d879e52e532880646213bcf457a5df45e9`. Déploiement `appgdep_6ad26413dbc08191bfa8ecf8ad935c92`, **succeeded**, audience publique conservée.

La même recette passe comme visiteur sur le site publié : `tmp_28f4f047`, sans erreur JavaScript. [Captures publiques](public/) de l’accueil, d’Ajouter et de la présentation Mascotte.
