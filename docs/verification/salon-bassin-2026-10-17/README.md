# Mobilier sautable et bassin au salon — 17 octobre 2026

## Implémenté

- **Mobilier.** Le canapé, la table, la lampe et le pot sont marqués `furniture` : ils ne s’escaladent plus comme des murs. Marcher contre un meuble dont le dessus est à 11 cm ou moins (assise, table) déclenche un petit bond qui pose la mascotte dessus ; l’élan est conservé pendant la montée. Les accoudoirs et le dossier demandent Espace. Le dossier physique rejoint le mur : plus d’interstice où la mascotte disparaissait.
- **Murs du salon.** Toujours grimpables, mais la mascotte reste sous leur bord ; auparavant, course + saut la faisait passer par-dessus le mur du fond et sortir de la pièce.
- **Marche.** Le frottement au sol ne s’applique plus à une mascotte qui marche : sa vitesse plafonnait à 0,045 m/s au sol contre 0,22 m/s prévus (et atteints sur les meubles). Elle marche désormais à 0,18 m/s.
- **Bassin au salon.** Nouveau décor `salon-pool`. Ajouter → Bassin d’eau, depuis le salon, l’installe devant le canapé ; le salon (décor, murs, mobilier, ombres) recule de 5 cm. Scène **Plongeon au salon**.
- **Entrer et sortir de l’eau en Incarner.** La margelle se franchit comme une marche ; nager contre le bord hisse la mascotte dessus (les six formes). Deux défauts du bassin corrigés : un corps qui quittait la margelle vers l’eau était téléporté à l’extérieur ; la margelle ne portait que les corps centrés au-dessus d’elle et comptait comme « en l’air ».
- **Déplacer** pose un objet sur le meuble ou l’obstacle survolé (jamais sur un mur).
- **Pause automatique retirée.** Une image de plus de 500 ms (fenêtre masquée, compilation) mettait la simulation en pause avec un message technique ; l’image est maintenant ignorée, le moteur écartant déjà le temps en trop.

## Vérifié dans le navigateur

`scripts/review-salon-basin.mjs`, Chrome avec WebGPU, serveur Portly `Jelly Text/dev` (5273), vrais appuis clavier :

1. `01-salon` → `02-bond-sur-assise` : Incarner, Z maintenu 1,5 s, le fantôme est assis sur l’assise.
2. `03-salon-avec-bassin` : Ajouter → Bassin d’eau garde le salon (`floor=salon-pool`).
3. `04-plongeon-attente` → `05-plouf` → `06-sortie-du-bassin` : scène Plongeon au salon, S depuis l’assise jusque dans l’eau, puis nage jusqu’au bord et sortie.

Aucune erreur JavaScript. Le rendu n’a pas été jugé sur téléphone.

## Testé sur CPU

`verify-salon-furniture.ts` (bond à pied et en diagonale pour trois formes, table, aucune prise sur le mobilier, mascotte gardée dans la pièce, décalage du salon, entrée dans l’eau depuis le sol et l’assise, sortie pour les six formes, pose par Déplacer), `verify-ui-toolbar.ts`, `verify-ui-scenes.ts`, `verify-mascot-control.ts`, puis `npm run check`.
