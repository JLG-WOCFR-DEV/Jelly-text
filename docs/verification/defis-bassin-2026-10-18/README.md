# Défis du bassin — lot 3 bloqué, 18 octobre 2026

## Implémenté

Aucun nouveau défi livré. Les sept défis existants, leur carte et leurs annonces sont conservés. La proposition complète (nage cumulée par session, margelle, seuil de vague, dix lignes, bannière et 24 confettis) est archivée dans `proposition-non-appliquee.patch`, contre le commit `0109acf`. **Cette proposition n'est ni appliquée ni validée comme livraison.** Elle permet de revoir le travail après résolution de la physique ; aucune application automatique.

**Bloqué : acceptation CPU « Surfer une vague » non tenue dans Grosses vagues.** Sur la première mascotte de la vraie composition, avec les quatre corps de la scène, douze secondes en Houle donnent une remontée maximale de **7,247 mm en 0,4 s**, sous les **plus de 15 mm** prescrits. Un premier trajet vers la berge plafonnait à **9,222 mm**. Les deux assertions positives ont échoué ; journaux `cpu-floating-failed.log` et `cpu-bank-first.log`. Le seuil n'a pas été abaissé et aucun fichier de physique, de vagues ou de rendu n'a été modifié.

Le lot s'arrête conformément à la règle. La carte de dix défis et la célébration ne sont pas montées. Leurs acceptations navigateur ne sont donc pas revendiquées.

## Vérifié dans le navigateur

`node scripts/review-defis-bassin.mjs http://127.0.0.1:5282/`, Chrome installé et visible : Plongeon au salon, marche dans l'eau, attente de plus de six secondes, sortie du bassin et carte existante de sept défis. Les captures prouvent le maintien du produit. Les rapports portent explicitement `newGoalsImplemented: false` et `celebrationImplemented: false`.

Les cinq recettes historiques sont rejouées sous `regressions/`.

## Testé sur CPU

`verify-basin-challenges-readiness.mjs` reproduit les mesures dans la vraie physique sans importer le tracker proposé. Il confirme que six secondes de nage et une sortie sur la margelle sont possibles, et rapporte séparément le critère de vague non atteint. Résultats dans `cpu.json`. Les tests de la proposition avaient passé nage cumulée avec interruption sèche, réinitialisation de session et sortie par la margelle avant l'échec du critère Surfer. La proposition n'a pas passé sa suite complète et n'est pas présentée comme validée.

Le `npm run check` final porte sur le produit conservé et reste exigé vert avant commit ; journal `check.log`. Les tests de célébration et du nouveau compteur ne sont pas livrés, le lot étant arrêté.

## Mesures et limites

Les mesures concernent les trajectoires indiquées, pas toutes les positions, toutes les formes ou Tempête. Elles suffisent à constater que la recette positive prescrite ne passe pas ; elles ne prouvent pas une impossibilité mathématique universelle. Aucun téléphone physique. Pour débloquer : intervention du propriétaire sur le critère d'acceptation, ou autorisation distincte de modifier la physique des vagues. Fichiers potentiellement concernés, restés intacts : `src/physics/wave-machine.ts`, `src/physics/water.ts` et le contrôle de la flottabilité dans `src/physics/world.ts`.

Le `check` complet final est vert (59 s, build 2,87 s). Dans Chrome, la carte est à `2 / 7` après canapé et plongeon ; les nouveaux objectifs ne sont pas présents. Échantillon de 2.00 s : 60.4 i/s, médiane 16.7 ms et p95 17.0 ms. Mesure de cadence sur ce Mac, pas un temps CPU/GPU isolé ni une mesure sur téléphone.

Les cinq régressions finales sont vertes : ergonomie 46,9 s, jeu 19,4 s, salon/bassin 28,0 s, chimère 17,9 s, vidéo/chimère 27,0 s. Ces durées décrivent l'exécution des recettes, pas le rendu.

Recoupement final en qualité Haute : les trois mascottes de Grosses vagues ont été incarnées séparément pendant douze secondes. Remontées maximales en 0,4 s : bunny 7.247 mm, mochi 5.107 mm, cloud 10.062 mm. Toutes restent sous les plus de 15 mm demandés. Le rapport est dans [final-scope.json](../lien-composition-2026-10-18/final-scope.json).
