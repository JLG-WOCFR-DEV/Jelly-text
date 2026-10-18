# Défis du bassin — lot B livré, 18 octobre 2026

## Historique du blocage (tour précédent)

### Implémenté

Aucun nouveau défi livré. Les sept défis existants, leur carte et leurs annonces sont conservés. La proposition complète (nage cumulée par session, margelle, seuil de vague, dix lignes, bannière et 24 confettis) est archivée dans `proposition-non-appliquee.patch`, contre le commit `0109acf`. **Cette proposition n'est ni appliquée ni validée comme livraison.** Elle permet de revoir le travail après résolution de la physique ; aucune application automatique.

**Bloqué : acceptation CPU « Surfer une vague » non tenue dans Grosses vagues.** Sur la première mascotte de la vraie composition, avec les quatre corps de la scène, douze secondes en Houle donnent une remontée maximale de **7,247 mm en 0,4 s**, sous les **plus de 15 mm** prescrits. Un premier trajet vers la berge plafonnait à **9,222 mm**. Les deux assertions positives ont échoué ; journaux `cpu-floating-failed.log` et `cpu-bank-first.log`. Le seuil n'a pas été abaissé et aucun fichier de physique, de vagues ou de rendu n'a été modifié.

Le lot s'arrête conformément à la règle. La carte de dix défis et la célébration ne sont pas montées. Leurs acceptations navigateur ne sont donc pas revendiquées.

### Vérifié dans le navigateur

`node scripts/review-defis-bassin.mjs http://127.0.0.1:5282/`, Chrome installé et visible : Plongeon au salon, marche dans l'eau, attente de plus de six secondes, sortie du bassin et carte existante de sept défis. Les captures prouvent le maintien du produit. Les rapports portent explicitement `newGoalsImplemented: false` et `celebrationImplemented: false`.

Les cinq recettes historiques sont rejouées sous `regressions/`.

### Testé sur CPU

`verify-basin-challenges-readiness.mjs` reproduit les mesures dans la vraie physique sans importer le tracker proposé. Il confirme que six secondes de nage et une sortie sur la margelle sont possibles, et rapporte séparément le critère de vague non atteint. Résultats dans `cpu.json`. Les tests de la proposition avaient passé nage cumulée avec interruption sèche, réinitialisation de session et sortie par la margelle avant l'échec du critère Surfer. La proposition n'a pas passé sa suite complète et n'est pas présentée comme validée.

Le `npm run check` final porte sur le produit conservé et reste exigé vert avant commit ; journal `check.log`. Les tests de célébration et du nouveau compteur ne sont pas livrés, le lot étant arrêté.

### Mesures et limites

Les mesures concernent les trajectoires indiquées, pas toutes les positions, toutes les formes ou Tempête. Elles suffisent à constater que la recette positive prescrite ne passe pas ; elles ne prouvent pas une impossibilité mathématique universelle. Aucun téléphone physique. Pour débloquer : intervention du propriétaire sur le critère d'acceptation, ou autorisation distincte de modifier la physique des vagues. Fichiers potentiellement concernés, restés intacts : `src/physics/wave-machine.ts`, `src/physics/water.ts` et le contrôle de la flottabilité dans `src/physics/world.ts`.

Le `check` complet final est vert (59 s, build 2,87 s). Dans Chrome, la carte est à `2 / 7` après canapé et plongeon ; les nouveaux objectifs ne sont pas présents. Échantillon de 2.00 s : 60.4 i/s, médiane 16.7 ms et p95 17.0 ms. Mesure de cadence sur ce Mac, pas un temps CPU/GPU isolé ni une mesure sur téléphone.

Les cinq régressions finales sont vertes : ergonomie 46,9 s, jeu 19,4 s, salon/bassin 28,0 s, chimère 17,9 s, vidéo/chimère 27,0 s. Ces durées décrivent l'exécution des recettes, pas le rendu.

Recoupement final en qualité Haute : les trois mascottes de Grosses vagues ont été incarnées séparément pendant douze secondes. Remontées maximales en 0,4 s : bunny 7.247 mm, mochi 5.107 mm, cloud 10.062 mm. Toutes restent sous les plus de 15 mm demandés. Le rapport est dans [final-scope.json](../lien-composition-2026-10-18/final-scope.json).


## Livraison après modification du critère

### Implémenté

La proposition archivée a été fusionnée avec les défis de ville. Le salon passe à dix défis ; la Mini-ville conserve son compteur de trois. Nager six secondes cumule le temps accepté de la session incarnée, hors interruptions sèches. Sortir de l'eau exige la nage puis un appui sur la margelle dans la seconde, pieds à ±6 mm. Surfer exige la nage, Houle ou Tempête, et **au moins 4 mm de remontée dans une fenêtre de 0,4 s**, selon l'autorisation du propriétaire. Les identités et transactions distinctes remettent la progression partielle à zéro. Aucun champ de composition ni changement de physique.

Au dixième défi du salon : toast « Tous les défis réussis ! », bannière « Bravo, tu connais tout le salon. » et 24 confettis de 1,6 s. Les confettis sont absents en mouvement réduit. La célébration ne revient qu'après Recommencer ; les trois défis de ville restent indépendants. Le runtime ne change que l'instantané du tracker, toujours derrière `liveCompanion()`.

### Testé sur CPU

`verify-challenges` : **1 742 assertions**, vraie physique, dont six secondes cumulées avec interruption sèche, nouvelle session, horloge discontinue, sortie réelle par la margelle, frontière exacte de 4 mm et fenêtre de 0,4 s. Les trois mascottes de Grosses vagues restent dans leur composition à quatre corps pendant douze secondes : **bunny 7,247 mm ; mochi 5,107 mm ; cloud 10,062 mm** de remontée maximale. Positif Surfer pour chacune en Houle ; négatif pour chacune en eau calme. La remontée seule ne suffit pas : même un rebond de flottabilité en eau calme ne valide rien. Célébration unique et réarmement après Recommencer testés ; les défis de ville restent verts. Journal `livraison/cpu.log`.

### Vérifié dans le navigateur

`node scripts/review-defis-bassin.mjs http://127.0.0.1:5283/ docs/verification/defis-bassin-2026-10-18/livraison` : Chrome installé, visible, WebGPU. Plongeon au salon valide Nager puis Margelle avec leurs toasts, carte **4 / 10**. Les trois mascottes incarnées séparément valident Surfer en Houle ; le négatif en eau calme dure douze secondes. Neuf objectifs préremplis puis six secondes de vraie nage valident le dixième : **24 particules**, ou **0** en mouvement réduit, bannière **10 / 10**, aucune nouvelle célébration au rechargement. Captures et rapport dans `livraison/`.

La première tentative choisissait la mascotte après le départ de la simulation : le mochi ne validait pas la fenêtre observée (`premier-essai.*`). La recette finale importe le document par Studio, en pause, puis choisit la mascotte avant Incarner. Aucun succès ni instantané physique n'est injecté.

`npm run check` complet vert (`livraison/check.log`). Les cinq recettes historiques sont rejouées dans `livraison/regressions/` ; leurs compteurs attendent désormais dix défis du salon.

### Limites

Les mesures sont celles de ces poses et de ces douze secondes. La règle observe le mode de la machine et la remontée du corps à flot ; elle ne mesure pas séparément la force de chaque vague. Aucun téléphone physique. La physique et les fichiers de rendu réservés à Claude restent intacts. Aucun fichier hors périmètre requis.
