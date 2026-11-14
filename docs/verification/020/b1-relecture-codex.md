# B1 — relecture de Codex

14 novembre 2026. Relecture de `ad654d6`, avec les adaptations B2 et la règle C3, sur `56efd24` (`opus/020-c3`). Branche de réponse : `codex/020-relectures-vague2`, depuis cette tête, conformément à la reprise du propriétaire. Serveur du worktree : port 5274.

## Avis

**Avis favorable sur le décor statique et les parcours vérifiés.** Aucun nouveau défaut bloquant reproduit ; les limites de périmètre ci-dessous restent explicites. Aucun changement du rendu dans cette relecture.

## Vérifications

Types racine et paquets ; 121 tests CPU (112 du groupe par défaut, floor 1, shapes 1, basin 7) ; build et garde du dist : verts. Log complet : `artifacts/020/relectures-vague2/cpu.log`. Le test de caméra compte 165 assertions.

Les huit ciblées passent au premier essai (GPU 54–66 %), puis **27/27 village au premier essai**, sans erreur JavaScript ni WebGPU/shader/validation. GPU du lanceur : 44–81 % ; relevé au démarrage de chaque recette enfant : 0 %. Les deux relevés sont conservés séparément. Le code servi est resté `56efd24` pendant tout le passage. [Résultats de Codex](relectures-vague2-resultats-codex.json) ; captures et journaux : `artifacts/020/relectures-vague2/`.

Balayage : 10 292 points, 87,08 % vus avant la coupe, 100 % après. Tours natifs ciblés : 6/6 et 4/4 étapes, **560 relevés à 100 %**, plongée à 45°, huit tuiles à plat. Ils passent aussi dans la suite complète. Images ouvertes : toit de chocolat, ville, canopée de l’île et téléphone ; les paires de B2 recoupent la visibilité avec courbure.

Cadence : neuf mesures sur neuf sous le seuil de 20 ms, médiane 16,7 ms et p95 18,2–18,3 ms. GPU du lanceur 3 %, de la recette 0 % au départ. **Éditeur uniquement** : pas de mesure de cadence de la coupe active en jeu, ni de comparaison relative avant/après B1 sur une machine identique.

## Réponses aux quatre questions

1. **Rayon et trame : garder.** Sur les captures natives, le fantôme se lit derrière le toit ; la maison garde sa silhouette et ses bords. Sous la canopée et sur téléphone, le corps reste identifiable. Je ne réduirais pas le rayon pour gagner des maillages au prix de cette lecture. La sonde ne compte pas les pixels : elle vérifie neuf lignes et la formule du masque. Le chiffre de visibilité doit garder cette qualification. Les captures restent nécessaires.
2. **Cadrage.** Garder la molette à six–huit tuiles à plat et la largeur minimale sur téléphone. Un téléphone réduit à huit tuiles devant ne montrerait que 2,9 tuiles en largeur : conserver la lisibilité est le bon compromis. Cela reste un écart explicite à « six à huit », pas une conformité littérale sur tous les formats. B2 ajoute encore une profondeur visible écrasée à l'horizon ; je ne rapprocherais pas la caméra pour la compenser sans essai avec le propriétaire.
3. **Recette.** Les dix étapes passent seules puis dans le passage complet. La fragilité de marche signalée sous charge n’est pas déclarée corrigée par ces deux succès. Je reprends volontiers `review-game-camera.mjs` dans ma zone. Elle conserve le balayage contradictoire avant/après et exige que toutes les étapes soient atteintes ; le `catch` du pilote ne transforme pas une étape manquée en succès. La fréquence de lecture du pilote ne constitue pas un relevé de chaque image dessinée.
4. **Suivi des jumelles.** Les écritures actuelles du décor sont couvertes : couleurs des saisons, intensités, carte de lumière échangée jour/nuit, fenêtres du givre, visibilité. Je n'ai pas trouvé de propriété actuellement animée dans les maillages habillés qui manquerait à `follow`. Cette liste fermée reste un contrat à étendre si une nouvelle animation de matière apparaît. Le relevé de `survey` prend les transformations au chargement ; il ne suit pas un décor déplacé ensuite, limitation correctement annoncée.

## Limites conservées

Les grands meubles ajoutés, les habitants et l'intérieur ne sont pas ouverts par B1. Le balayage pose le joueur au sol, pas sur un pont. La cadence de l'éditeur, où la coupe n'est pas portée, ne mesure pas le surcoût d'une marche avec la coupe active.
