# Joystick — lot 2 bloqué, 18 octobre 2026

## Implémenté

Aucune modification du produit. La croix tactile fonctionnelle est conservée. Le lot est arrêté avant de monter un contrôle sans effet.

**Bloqué : le raccord analogique et le retour au contact d'un meuble sortent des fichiers autorisés.** `mountExplorePad` est monté dans `src/ui/chrome.ts` avec `onControl` ; `ChromeOptions` n'expose que `onExploreControl(action, pressed)`. Le runtime relie ce port à `exploreKeys.control(action, pressed)`. Un `onStick(x, y)` demande donc deux raccords, dans `src/ui/chrome.ts` et dans les options de `mountChrome` dans `src/runtime.ts`. Le premier n'est pas autorisé dans le lot 2 et le second n'est pas `applyExploreIntent`, seule zone du runtime autorisée par le lot. La vibration au premier contact d'un meuble demande en plus `onBodyEvent` dans le runtime, pour distinguer le direct de la relecture. Aucun événement global, type détourné ou lecture du DOM ne contourne ces limites.

## Vérifié dans le navigateur

`node scripts/review-joystick.mjs http://127.0.0.1:5282/`, vrai Chrome visible, 390 × 844, `hasTouch: true`. Capture des commandes existantes et marche par contact tactile CDP maintenu 1,5 s, puis relâchement. Le rapport indique explicitement `implementedJoystick: false` et le critère analogique non mesuré. Ce passage vérifie la conservation du produit, pas l'acceptation du joystick.

Les cinq recettes historiques sont rejouées dans `regressions/`.

## Testé sur CPU

`verify-joystick-readiness.mjs` fait marcher deux mascottes dans la vraie physique inchangée, avec les commandes 0,5 et 1. Il vérifie que la petite valeur marche plus lentement et inspecte les deux ports manquants. La physique ne bloque donc pas le joystick. `npm run check` est relancé, journal `check.log` ; les tests `setStick`, `stickWalk`, capture et annulation du stick ne sont pas implémentés, puisque le raccord autorisé manque.

## Mesures et limites

Le rapport de préparation contient les vitesses CPU et leur rapport. Le navigateur mesure le déplacement de la croix existante et un échantillon de cadence ; il ne mesure pas le rapport bord/mi-course du stick, absent. Aucun téléphone physique ni vibration matérielle testés. Pour débloquer : autoriser les deux raccords cités, le chemin d'événement de contact dans le runtime, et le port de `onStick` dans les options Chrome.

Le premier `check` a passé tous les tests puis rejeté l’import Node `node:fs` du script de préparation en TypeScript (le dépôt ne fournit pas les types Node). Ce script autonome est désormais en `.mjs`, comme les autres recettes qui lisent des fichiers ; aucune dépendance ajoutée. Le journal initial est conservé dans `check-first.log`, puis le `check` complet est relancé.

La première matrice historique s'est figée après la sixième capture d'ergonomie, au-delà de son délai de six minutes. Le job a été arrêté par Portly ; les captures restent dans `regressions-interrupted/`. Le lanceur borné utilise maintenant SIGKILL à l'expiration de son sous-processus, pour que l’arrêt d’un sous-processus ne bloque pas indéfiniment la matrice. Les assertions restent inchangées. Une nouvelle matrice tourne après le `check`, sans compilation concurrente.

Vitesses après 180 pas physiques : 0,079607 et 0,159215 m/s (rapport 2). Croix tactile : 23.8 cm de déplacement après maintien puis freinage. Cadence observée sur 2.01 s : 60.3 i/s, médiane 16.7 ms, p95 18.4 ms. Le `check` final est vert ; build de 1 min 2 s.

La matrice finale est entièrement verte : ergonomie 75,2 s, jeu 20,6 s, salon/bassin 36,3 s, chimère 19,0 s, vidéo/chimère 22,1 s. Ces durées de recette ne sont pas des temps de rendu. Résultats bruts dans `regressions/results.json`.
