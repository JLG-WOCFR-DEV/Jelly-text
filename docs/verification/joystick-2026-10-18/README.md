# Joystick — lot A livré, 18 octobre 2026

## Historique du blocage (tour précédent)

### Implémenté

Aucune modification du produit. La croix tactile fonctionnelle est conservée. Le lot est arrêté avant de monter un contrôle sans effet.

**Bloqué : le raccord analogique et le retour au contact d'un meuble sortent des fichiers autorisés.** `mountExplorePad` est monté dans `src/ui/chrome.ts` avec `onControl` ; `ChromeOptions` n'expose que `onExploreControl(action, pressed)`. Le runtime relie ce port à `exploreKeys.control(action, pressed)`. Un `onStick(x, y)` demande donc deux raccords, dans `src/ui/chrome.ts` et dans les options de `mountChrome` dans `src/runtime.ts`. Le premier n'est pas autorisé dans le lot 2 et le second n'est pas `applyExploreIntent`, seule zone du runtime autorisée par le lot. La vibration au premier contact d'un meuble demande en plus `onBodyEvent` dans le runtime, pour distinguer le direct de la relecture. Aucun événement global, type détourné ou lecture du DOM ne contourne ces limites.

### Vérifié dans le navigateur

`node scripts/review-joystick.mjs http://127.0.0.1:5282/`, vrai Chrome visible, 390 × 844, `hasTouch: true`. Capture des commandes existantes et marche par contact tactile CDP maintenu 1,5 s, puis relâchement. Le rapport indique explicitement `implementedJoystick: false` et le critère analogique non mesuré. Ce passage vérifie la conservation du produit, pas l'acceptation du joystick.

Les cinq recettes historiques sont rejouées dans `regressions/`.

### Testé sur CPU

`verify-joystick-readiness.mjs` fait marcher deux mascottes dans la vraie physique inchangée, avec les commandes 0,5 et 1. Il vérifie que la petite valeur marche plus lentement et inspecte les deux ports manquants. La physique ne bloque donc pas le joystick. `npm run check` est relancé, journal `check.log` ; les tests `setStick`, `stickWalk`, capture et annulation du stick ne sont pas implémentés, puisque le raccord autorisé manque.

### Mesures et limites

Le rapport de préparation contient les vitesses CPU et leur rapport. Le navigateur mesure le déplacement de la croix existante et un échantillon de cadence ; il ne mesure pas le rapport bord/mi-course du stick, absent. Aucun téléphone physique ni vibration matérielle testés. Pour débloquer : autoriser les deux raccords cités, le chemin d'événement de contact dans le runtime, et le port de `onStick` dans les options Chrome.

Le premier `check` a passé tous les tests puis rejeté l’import Node `node:fs` du script de préparation en TypeScript (le dépôt ne fournit pas les types Node). Ce script autonome est désormais en `.mjs`, comme les autres recettes qui lisent des fichiers ; aucune dépendance ajoutée. Le journal initial est conservé dans `check-first.log`, puis le `check` complet est relancé.

La première matrice historique s'est figée après la sixième capture d'ergonomie, au-delà de son délai de six minutes. Le job a été arrêté par Portly ; les captures restent dans `regressions-interrupted/`. Le lanceur borné utilise maintenant SIGKILL à l'expiration de son sous-processus, pour que l’arrêt d’un sous-processus ne bloque pas indéfiniment la matrice. Les assertions restent inchangées. Une nouvelle matrice tourne après le `check`, sans compilation concurrente.

Vitesses après 180 pas physiques : 0,079607 et 0,159215 m/s (rapport 2). Croix tactile : 23.8 cm de déplacement après maintien puis freinage. Cadence observée sur 2.01 s : 60.3 i/s, médiane 16.7 ms, p95 18.4 ms. Le `check` final est vert ; build de 1 min 2 s.

La matrice finale est entièrement verte : ergonomie 75,2 s, jeu 20,6 s, salon/bassin 36,3 s, chimère 19,0 s, vidéo/chimère 22,1 s. Ces durées de recette ne sont pas des temps de rendu. Résultats bruts dans `regressions/results.json`.


## Livraison après autorisation

### Implémenté

Stick tactile de 120 px, pastille de 52 px, zone morte 0,12 et amplitude bornée ; orientation suivant la caméra et course au-delà de 0,85. Sauter mesure 64 px, Courir reste masqué dans le DOM. Les quatre boutons restent accessibles, le clavier indépendant du relâchement tactile. Pause, annulation, capture perdue, onglet masqué, flou et destruction recentrent le stick.

Les ports `onStick` traversent Chrome jusqu'au runtime. En direct, le saut et le premier impact sur chaque meuble demandent une vibration de 12 ms ; un nouveau saut réarme le contact. Aucun appel en relecture, en export ou avec mouvement réduit ; aucun appel sans pointeur grossier. La physique n'a pas changé.

### Vérifié dans le navigateur

`node scripts/review-joystick.mjs http://127.0.0.1:5283/ docs/verification/joystick-2026-10-18/livraison` : Chrome installé, visible, WebGPU, 390 × 844, tactile. Captures examinées. Sur sol dégagé, maintien vers le haut 1,5 s : **10,74 cm** à mi-course et **42,44 cm** au bord, rapport **3,95** (minimum 1,7). Déplacement résiduel après freinage : **0 mm** dans la fenêtre de 0,7 s. Le saut appelle le stub `vibrate(12)` ; mouvement réduit le supprime. Dans le vrai salon, le bond automatique produit deux contacts distincts à 12 ms, sans répétition à l'arrêt. Rapport et captures dans `livraison/`.

### Testé sur CPU

`verify-explore` : **66 assertions** ; `verify-ui-explore-pad` : **37 assertions**, dont vecteur borné, rotation, zone morte, coexistence clavier, annulations et garde de vibration direct/mouvement réduit. Typecheck vert (`livraison/cpu.log`). `npm run check` complet vert (`livraison/check.log`). Les cinq recettes historiques sont rejouées dans `livraison/regressions/`.

### Limites

La vibration est observée par stub dans Chrome ; aucun téléphone physique. Les vitesses sont des déplacements sur 1,5 s avec accélération, pas des vitesses instantanées. Les petits retours élastiques du moteur restent inchangés. Aucun fichier hors périmètre requis.
