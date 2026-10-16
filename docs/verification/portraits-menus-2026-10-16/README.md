# Portraits 2D des menus — 16 octobre 2026

## Implémenté

Nouvelle famille vectorielle pour les six personnages : goutte, mochi, nuage, lapin, étoile et petit fantôme. Les illustrations sont dessinées pour leur taille dans les menus, avec de petits yeux arrondis, une bouche discrète, des joues légères et un reflet doux. Leurs couleurs proviennent des matériaux existants.

Un composant commun sert Ajouter, les vignettes de Scènes, le portrait de la mascotte sélectionnée et ses douze expressions. Le choix de forme dans Ajouter actualise immédiatement l’illustration. Le panneau Mascotte et sa planche d’expressions reprennent la forme et la couleur sélectionnées. La goutte simple utilise le même dessin, sans visage.

Le visage 3D et la physique restent hors de cette modification. Les images sont des SVG locaux sans animation, sans dépendance ajoutée, sans identifiants SVG partagés entre les couleurs et sans nouveau chargement réseau. Les boutons conservent leurs noms accessibles ; les dessins sont décoratifs et ne prennent pas le focus.

## Vérifié dans le navigateur

Recette `scripts/review-menu-portraits.mjs`, sur le serveur Portly existant 5273 :

- état initial conservé dans [before](before/), passage vert `tmp_170fdce6` ;
- nouvelle version dans [after](after/), passage vert `tmp_c381cec3` ;
- menus Scènes et Ajouter, portrait sélectionné et douze expressions ;
- choix successif des six formes dans Ajouter, avec contrôle de l’illustration affichée ;
- insertion depuis ce menu puis passage au lapin dans Mascotte : le portrait suit le choix ;
- écran 390 × 844 et mouvement réduit, aucun débordement horizontal ;
- aucune erreur JavaScript.

La [planche des six formes](personnages.png) montre trois couleurs et le rendu à 32 px. Elle est produite depuis le même composant par `review-portrait-gallery.mjs` (`tmp_41b8134e`). Les captures ont été inspectées visuellement.

Le dernier passage `tmp_237bab53` recapture aussi le portrait sélectionné après défilement sur mobile ; il est vert.

## Testé sur CPU

Les tests existants passent : expressions (62 assertions), barre d’outils (33), panneau Mascotte (27), scènes (90), puis TypeScript sans erreur. Portly `tmp_c381cec3`. Ces tests couvrent les contrats d’interface ; le jugement sur les dessins provient des captures du navigateur.

Build et validation de la distribution : `npm run build && node scripts/verify-dist.mjs`, Portly `tmp_a41a411a`, verts. Les contrôles CPU ciblés sont utilisés pour cette modification d’illustrations ; la suite physique complète n’a pas été rejouée.

## Publication

Version **4**, publiée avec Sites le 16 octobre à **17 h 44 (Paris)** sur [le même lien public](https://jelly-text-playground.jewoc.chatgpt.site/), audience conservée. Application `fd39a56c63124e361864097fcf8d836b9ce1d14f`, source dédiée Sites `e56f4c04f954ed740342b16420bbd1bebf96abd7` ; déploiement `appgdep_6ad2466a1a688191a2efdf4d682991d9`, `succeeded`.

La recette complète passe aussi sur le site publié, dans un contexte visiteur : Portly `tmp_80ec186b`, aucune erreur, asset `index-Czm5dyON.js`. [Captures publiques](public/) : Ajouter, Scènes, portrait, expressions, six formes et mobile avec mouvement réduit.
