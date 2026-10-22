# V8 — Téléphone et clavier

Le bandeau suit le bord inférieur réel de la barre d'outils, observé à son redimensionnement. Sur téléphone, Village regroupe collection, courrier et préférences. Poches, dialogue, atelier et Aménager sont des feuilles du bas. Modales isolées, arrière-plan inerte, flèches et tabulation contenues, focus rendu à la fermeture. L'aide décrit les touches. Aperçus décoratifs ajoutés à la boutique et la Bonbonthèque.

Lecture de sauvegarde mise en cache par abonnement ; les formatteurs de date sont créés une fois, l'heure change à la minute. Navigation et trouvailles évitent les sérialisations répétées de la composition. Les cartes de lumière restent compatibles. Les défis en direct reçoivent l'heure effective sans écriture dans le document ; annuler/refaire réapplique correctement cette lumière.

Les boules tombées se reconstruisent depuis la graine et les drapeaux quotidiens : le blocage de persistance V6 est résolu, sans position dans la sauvegarde.

## Vérifications

Portly : `npm run check`, vert dans `check-livre.log`. Les anciens tests ne sont pas affaiblis ; deux assertions vérifient la reconstruction des boules après rechargement. Les vérifications CPU V0 à V7 restent vertes.

Chrome installé visible, `telephone3/` : **390 × 844 et 320 × 640**, Poches, Dialogue, Aménager et Atelier, sans débordement horizontal, boutons d'au moins 44 px, Action tactile et focus de la modale vérifiés. Dix captures. Le premier essai a détecté le bandeau par-dessus Incarner ; son placement suit désormais la vraie barre, sans clic forcé. `review-ergonomie` appelle aussi cette vérification, en conservant ses tests historiques.

`clavier/` : **cinq ramassages par marche continue**, vraie physique et touches de direction, sauts existants si nécessaire, I, jet puis reprise avec Entrée. Un seul placement initial de fixture ; aucun Studio ni repositionnement entre les cinq objets. Deux captures et trace des dix-sept segments. Le blocage de promenade V1 est résolu.

## Performance et limites

Mesures natives dans `performance-preparee/`, 30 s par scénario, médiane 16,7 ms partout : Auto jour p95 18,6 ms, Auto nuit 18,7 ms ; Éco jour 18,6 ms, Éco nuit 18,7 ms. Charge cinq minutes de 3,78 à 3,46. **Bloqué : Auto passe de trois à deux habitants**, même après exclusion explicite de la préparation des ressources. Les valeurs Auto ne qualifient donc pas le budget à trois. Les assertions de population et de p95 restent strictes et la recette échoue sur ce critère. **Trois habitants maintenus en Équilibrée**, `trois-habitants/` : p95 **31,8 ms le jour**, **33,3 ms la nuit**, médiane **16,7 ms** ; charges cinq minutes 3,01 et 3,15. Budget de 20 ms non atteint, assertion conservée. Nouveaux actifs binaires : **0 octet**. Téléphones simulés dans Chrome, aucun téléphone réel. Les ressources des poches gardent des initiales ; les seize meubles disposent de portraits. Les entrées/sorties animées par les portes de V2 restent à faire.
