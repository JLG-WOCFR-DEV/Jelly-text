# Annonces et couleurs au clavier — lot 0, 18 octobre 2026

## Implémenté

Région polie unique, annonces remises au cadre suivant, délai de 1,5 s entre messages et répétitions ignorées pendant 3 s, nettoyage des tâches à la destruction. Les défis sont annoncés par le chemin `completeChallenge`, déjà réservé au direct ; greffe, arrachage et entrée en Incarner sont gardés par `liveCompanion()` dans le runtime. C ouvre les couleurs de l'unique objet sélectionné, centré sous la barre ; sans sélection, une annonce explique le geste. Aide complétée. Contour vert de 2 px, décalage de 2 px et anneau blanc de 4 px ; le rail ne coupe plus le focus.

## Vérifié dans le navigateur

Recette : `node scripts/review-a11y-live.mjs http://127.0.0.1:5282/`. Chrome installé, `channel: 'chrome'`, `headless: false`. Captures et assertions dans `review.json` ; les cinq recettes historiques ont leur propre dossier sous `regressions/` et un résultat agrégé dans `regressions/results.json`.

## Testé sur CPU

`verify-announcer.ts` : 8 assertions, horloge injectée, cadre différé, répétition, espacement et destruction. `verify-ui-help.ts` vérifie le rappel C. Vérification complète `npm run check`, journal `check.log`.

## Limites et périmètre

**Bloqué : l'annonce « Vidéo prête » n'est pas raccordable dans les fichiers du lot 0.** Le résultat vidéo est privé à `src/ui/video-panel.ts`, non autorisé dans ce lot ; le runtime n'en reçoit aucun signal. Aucun observateur DOM ne contourne cette limite. Le raccord sera fait au lot 1, qui autorise ce fichier. Le toast visuel des défis reste identique.

La lecture d'écran est vérifiée par les attributs et mutations de la région dans Chrome ; aucun lecteur d'écran externe ni téléphone physique. Les recettes ne constituent pas une mesure de performance sur téléphone. Aucun fichier physique, moteur ou schéma de document modifié.

## Mesures

Échantillon final conservé `requestAnimationFrame` de 2.01 s sur ce Mac : 60.3 i/s, médiane 16.7 ms, p95 18.4 ms. Ce sont des intervalles de présentation, pas des temps CPU ou GPU isolés. Le build donne 45,22 Ko de CSS (9,58 Ko gzip) et 1 507,20 Ko de JavaScript (450,53 Ko gzip) ; avertissement Vite préexistant sur la taille du paquet. La machine partagée était chargée : le build a pris 3 min 39 s.

Les cinq recettes historiques sont vertes. `play-first` a nécessité une relance : le premier glisser a été traité comme un appui long sous charge ; la relance complète, sans modification du produit ni des assertions, vérifie attraper, poser, incarner, revenir à Toucher et les commandes tactiles. L'échec initial reste dans `regressions/play-first.log`, la relance et les captures dans `regressions/play-first/review.json`.

Le lot 1 raccorde désormais « Vidéo prête » depuis `video-panel.ts`, sans modification du runtime ni du service vidéo. Le blocage ci-dessus décrit la limite au moment du commit du lot 0.
