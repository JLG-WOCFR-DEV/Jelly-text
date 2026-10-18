# Partage vidéo et PNG — lot 1, 18 octobre 2026

## Implémenté

Une feuille en verre commune aux vidéos et PNG affiche le vrai fichier local. Partager n'est monté que si `canShare({ files })` l'accepte ; il transmet un `File` et le titre Jelly Text. Une annulation native laisse la feuille ouverte, les autres échecs proposent de télécharger. Télécharger reste explicite. Échap, Fermer et le voile ferment ; le focus est contenu, commence sur Partager ou Télécharger et revient à la commande d'origine. Pour la vidéo, le panneau Export est rouvert afin que cette commande soit visible. Les URL d'aperçu sont révoquées à la fermeture, au remplacement et à la destruction.

L'export d'image ne télécharge plus automatiquement. Le service vidéo reste inchangé. « Vidéo prête » est maintenant annoncé depuis le résultat de l'enregistrement direct : cela termine le raccord différé du lot 0.

## Vérifié dans le navigateur

`node scripts/review-share.mjs http://127.0.0.1:5282/`, Chrome installé (`channel: 'chrome'`, `headless: false`). Le partage natif est doublé par `addInitScript` et enregistre les métadonnées du vrai `File` ; aucune destination externe n'est appelée. Le parcours vérifie les deux aperçus, leurs téléchargements de plus de 20 Ko, l'absence de téléchargement avant le choix, le focus, le clavier, le voile et l'absence de partage natif. Captures et mesures : `review.json`.

Les cinq recettes historiques sont rejouées sous `regressions/`. La recette vidéo choisit désormais Télécharger dans la feuille, en conservant ses assertions de chimère et de vrai WebM.

## Testé sur CPU

`verify-share-sheet.ts` : 10 assertions, dont `canShare` absent, PNG transmis comme `File`, AbortError silencieux, erreur ordinaire, destruction, URL et focus. `verify-ui-export.ts` : 41 assertions ; vérifie le téléchargement seulement après clic. Suite complète : `npm run check`, journal `check.log`.

## Limites

Le dialogue système de partage est simulé dans Chrome de bureau ; aucun essai sur téléphone physique ni envoi vers une application externe. La vidéo reste une capture du canevas en direct, sensible aux onglets masqués et à la charge de la machine. Aucun nouveau champ de composition ni dépendance.

## Mesures

WebM : 645,247 octets ; PNG : 1,083,609 octets. Échantillon de 2.01 s : 60.1 i/s, médiane 16.7 ms, p95 18.4 ms. Intervalles `requestAnimationFrame` sur ce Mac, sans mesure CPU/GPU isolée ni extrapolation à un téléphone.

Les cinq régressions sont vertes (`regressions/results.json`). Les premiers passages d'ergonomie et de jeu ont été perturbés par le rechargement de Vite pendant la finition ; les reprises stables sont conservées dans `regressions/retry-2/`, sans modification des assertions. Le build a pris 25,77 s.

À 390 px, la feuille mesure 358 px ; tous ses boutons mesurent au moins 44 px. Avec les préférences de mouvement et de transparence réduits, elle est opaque (`rgb(255,254,251)`) et sans animation.
