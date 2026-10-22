# V0 — Fondations

Village séparé de la composition : clé versionnée `jelly-village-v1`, validation et migration depuis rien, horloge et stockage injectés, écriture différée et tolérance au stockage bloqué. Le retour en arrière de l’horloge ne réinitialise pas une journée déjà jouée. Six habitants validés restent dans la composition, à leur porte ; ils sont exclus de la projection simulée tant que V2 ne les fait pas sortir. Le joueur est le fantôme myrtille, avec JELLY sur la place. Les décors explicitement demandés gardent leur accueil historique.

L’heure réelle est une préférence locale, cochée au premier lancement. Le rendu en direct la résout à la minute ; le document, l’enregistrement, la relecture et l’export gardent `light.hour`. Bandeau avec jour, heure et pépites, masqué hors du village.

Commandes via Portly, dans ce worktree :

```sh
npm run check
node scripts/review-village.mjs http://127.0.0.1:5286/ docs/verification/village-V0-2026-10-22/chrome-final
```

Chrome installé visible, WebGPU, horloge Playwright à 10 h le 22 octobre : bandeau visible, case cochée et curseur du document à 23 h ; 123 pépites conservées au rechargement ; horloge avancée au 23 à 5 h 01, journée renouvelée. Captures et états dans `chrome-final/`. Les tentatives précédentes conservent le diagnostic du bandeau monté trop tôt ; l’ordre de montage est corrigé.

CPU : 19 assertions nouvelles de sauvegarde et 3 d’heure réelle dans `verify-daylight`, sans modification des assertions historiques. `npm run check` et TypeScript sont consignés dans leurs journaux.

Aucun nouvel actif binaire (0 octet), aucun fichier protégé modifié. Pas encore de mesure avec trois habitants : ils sont à la maison dans ce lot. La cadence indicative de recette n’est pas un banc de performance : horloge Playwright installée et charge à cinq minutes comprise entre 160,60 et 243,86. Pas de téléphone physique.
