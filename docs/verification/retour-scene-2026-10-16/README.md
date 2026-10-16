# Retour apparent au début pendant un geste — 16 octobre 2026

## Cause et correction

Le callback `reportOcclusion` du runtime appelait `frameAll()` dès que les rectangles du chrome changeaient. Cela concernait aussi une variation de largeur d’un pixel et les variations de barre de statut pendant un geste. La caméra perdait alors le zoom et le point visé choisis ; les positions physiques ne repartaient pas à zéro. Le même callback était présent dans le commit `b887e6b` publié sur GPT Sites.

La correction laisse ce callback redimensionner le canevas. Le cadrage initial et les actions explicites, dont **Tout cadrer**, restent disponibles. Les variations de l’interface ne recentrent plus la scène pendant la manipulation.

## Vérifié dans le navigateur

- Sur la version publique, plus de trois minutes au repos : temps de simulation de 23,903 à 215,127 s, sans retour en arrière. Aucune erreur serveur ni erreur console. Une pause automatique après une image supérieure à 500 ms a aussi été observée ; elle est distincte du saut de caméra.
- Boucle publique de glisser, relâcher, malaxer et redimensionner : [états et captures](review.json). Ce premier essai ne suffisait pas à isoler le saut de caméra ; la physique y conservait ses positions.
- Reproduction minimale sur le runtime de production : [avant](view-before/review.json), distance de caméra de 0,3569385 à 0,469254 m pour **1 px** de variation de largeur, soit +31,47 %.
- Reproduction pendant une saisie réelle : [avant correction](gestures-before/review.json), saut de distance de **+13,68 %** en Déplacer et en Malaxer (`tmp_7145d9e9`, test rouge).
- [Après correction](view-after/review.json) et [gestes corrigés](gestures-after/review.json) : rapport des distances **1 exactement** dans les deux modes (`tmp_98b89446`). Les sondes ne modifient ni la caméra ni la simulation ; elles lisent la caméra utilisée par le vrai runtime.
- Le bouton **Tout cadrer** reste opérationnel, vérifié séparément après les deux gestes (`tmp_623be91e`).

## Testé sur CPU

Une sonde temporaire sur le vrai moteur a vérifié que des changements de caméra, lumière et qualité ne remettaient pas un monde déjà évolué à ses positions initiales (`tmp_8f4b8648`). Elle a été retirée après diagnostic. La régression du cadrage reste couverte au niveau navigateur, où les rectangles de l’interface et la caméra sont réellement couplés.

Les essais sur le navigateur intégré sont distingués des recettes automatisées Chrome. Aucun de ces résultats ne constitue une qualification de téléphone.

Suite complète `npm run check` verte après correction (`tmp_5a53eb51`), dont TypeScript, compilation et vérification des URL de distribution.

## Publication et vérification publique

La source commitée `5be046c1218b5e513e4491c7b43cb77bc872b94c` a été compilée dans une archive de source isolée (`tmp_91d08e01`), sans le banc mobile en préparation. Le helper Sites a synchronisé sa copie statique dédiée, révision `efbc6a09b6feee29c124a5784b892608c0f502cb` ; aucun push GitHub.

Version Sites **2** : `appgprj_6ad220f9d9348191ba7fe33680fdf4fd~appgver_bcc150c326f08191801130c89f0635ec`. Déploiement `appgdep_6ad23723702481918878b130758a7f38`, **succeeded**, 14:39:49 UTC, audience publique conservée.

Recette du site public sans sonde de caméra privée (`tmp_742ed67c`) : [avant](public/avant.png), [après](public/apres.png), [mesures de pixels](public/pixels.json). Déplacement du centre du personnage bleu : **0,083 px** pour 1 px de variation de largeur. [État du navigateur et asset réellement servi](public/review.json), aucune erreur console. Le test analyse les pixels, sans altérer les captures.
