# Sauter sur le mobilier et découvrir Incarner — 16 octobre 2026

## Implémenté

Le salon possède maintenant des supports physiques correspondant à son mobilier : canapé (assises, accoudoirs, dossier et coussins), table et objets posés, lampadaire et pot. Les volumes utilisent les dimensions du générateur du décor. Les autres sols ne reçoivent aucun de ces supports. Le moteur conserve son pas fixe de 1/240 s et ses commandes de saut existantes.

Sélectionner une mascotte affiche une carte « Mascotte sélectionnée » avec un bouton **Incarner**. Cette action prend le contrôle de la sélection courante. La carte disparaît pendant le contrôle et à la désélection ; elle revient après Échap si la mascotte reste sélectionnée. Les opérations en cours désactivent l’action. La carte ne déclenche pas de geste dans la scène et n’ajoute aucune animation.

## Vérifié dans le navigateur

`scripts/review-furniture.mjs`, Portly `tmp_8cde7376`, Chrome avec WebGPU, serveur existant sur 5273 :

- sélection puis clic réel sur **Incarner**, commande clavier Maj + Z + Espace ;
- atterrissage sur l’assise (centre à 0,129 m, surface à 0,101 m), puis nouveau saut depuis l’assise et retour stable ;
- atterrissage sur la table (centre à 0,122 m, surface à 0,094 m) ;
- adhérence réglée à zéro dans la scène de recette : ces trajets passent par le saut, sans escalade ;
- Échap réaffiche l’action ;
- écran 390 × 844, DPR 2 : bouton visible, utilisable et sans débordement horizontal ; la désélection le masque ;
- aucune erreur JavaScript.

La fixture observe les positions et projette la mascotte pour cliquer dessus. Elle ne déplace pas le corps pendant la recette. Les captures et les trajectoires sont dans ce répertoire. L’essai de saut vers le dossier depuis le bord de l’assise rencontre le coussin placé devant lui ; il n’est pas présenté comme validé par ce trajet. Le support du dossier est vérifié séparément sur CPU.

## Testé sur CPU

- `verify-salon-furniture.ts` : 20 assertions, supports stables sur assise, accoudoir, dossier et table ; absence de mobilier invisible sur les autres sols ; deux trajectoires de saut identiques à pas fixe, sans escalade. Portly `tmp_7b7161bb`, puis `tmp_a4fe73d4`.
- `verify-ui-mascot-selection.ts` : 11 assertions sur visibilité, sélection, contrôle, désélection, blocage pendant une opération et destruction. Portly `tmp_c1867857`.
- Les attentes existantes sur les solides du salon incluent les nouveaux supports.
- `npm run check` complet : Portly `tmp_07fe2ef4`, vert, TypeScript et distribution inclus.

Les tests CPU ne constituent pas une mesure de performance sur téléphone.

## Publication vérifiée

Version 3 sur [la démo publique](https://jelly-text-playground.jewoc.chatgpt.site/), déploiement réussi à 15:07:52 UTC. Le build est issu de la révision applicative `eca27bf4b8b1f4455cb65e05ad860e8e5e46e2d5` (les ajouts de mobilier et de contrôle sont dans `89275a8`).

`review-public-controls.mjs`, Portly `tmp_e185a7b9`, passe dans un contexte visiteur sans connexion : sélection réelle, action **Incarner**, entrée en contrôle et retour par Échap. Le changement de largeur de 1 px conserve la vue (déplacement du centre des pixels de la mascotte : **0,083 px**), sans erreur JavaScript. [Captures et états publiés](public/). Les sauts sur les supports sont qualifiés par la recette locale décrite ci-dessus ; cette vérification du site publié ne prétend pas les rejouer tous.
