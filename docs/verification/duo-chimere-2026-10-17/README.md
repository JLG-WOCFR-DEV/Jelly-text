# Chimère à deux visages — 17 octobre 2026

Décision du propriétaire : deux mascottes peuvent fusionner en une chimère qui garde ses deux visages.

## Implémenté

- **Deux mascottes peuvent se lier** : `canFuseIdentities` accepte désormais toute paire. Chaque visage reste dessiné sur son propre corps ; deux mascottes liées passent par le champ de surface commun, ce qui dessine le col de fusion.
- **Greffe entre mascottes** (`JellyWorld.graftPair`). Après 1,5 s collées, la mascotte incarnée porte l'autre ; sinon c'est la plus ancienne. Pas de chaîne : une invitée ne porte jamais rien, et un hôte n'est jamais porté. Une lettre ne se greffe pas sur la tête invitée.
- **Deux têtes.** La mascotte invitée se place à 90° du visage de l'hôte (`seatBesideFace(…, faceForward)`) et regarde dans la même direction (orientation relative 0) : les deux visages tournent ensemble.
- **Pilotage.** Incarner la tête invitée transmet ses commandes à l'hôte (`graft.relay`) : toute la créature marche, saute et grimpe ; lâcher les commandes l'arrête.
- **Composition.** `graftedTo` est accepté sur une mascotte, à condition que l'hôte ne soit pas lui-même porté et que l'invitée ne porte rien. L'annulation, l'export et le rechargement fonctionnent comme pour les lettres.
- **Scène Duo** : la fusion passe sur « contact », avec le texte « Colle-les longtemps : une chimère à deux visages. »
- **Aide** : entrées « Fusionner » et « Chimère » mises à jour.

## Vérifié dans le navigateur

`scripts/review-duo-chimera.mjs`, Chrome avec WebGPU :

- `01-duo` : scène de départ.
- `02-chimere-deux-visages` : le bonbon placé contre la gelée (Studio → Position) donne « Annuler : Devenir une chimère » et `data-grafts=1`. Les deux visages sont visibles, côte à côte, regard vers l'avant.
- `03-chimere-promenade` : ArrowDown pendant 1,4 s, la créature marche d'un bloc (Incarner, `data-grafts=1`).

## Testé sur CPU

- `verify-chimera` (25 assertions) : greffe entre mascottes et hôte le plus ancien, place à côté et même regard, pilotage par la tête invitée et arrêt, absence de chaîne, hôte incarné prioritaire.
- `verify-chimera-document` (17 assertions) : seconde tête enregistrable, chaîne refusée.
- `verify-physics` : un contact bref ne fait pas encore une créature ; un contact prolongé donne une chimère qui garde ses deux mascottes.
- Puis `npm run check`.

## Limites

- Les deux têtes ne réagissent pas encore l'une à l'autre (pas de regard échangé).
- Une troisième mascotte peut se greffer sur l'hôte, mais pas sur la tête invitée.
