# Vérification — rafraîchissement du studio — 26 septembre 2026

Branche `codex/grok-g10-a11y`, HEAD `573d35825faa7437326d601eda87198c43485ce6`. Aucun commit. Serveur utilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`.

## Problème, changement, résultat attendu

Le studio demandait de deviner les outils (icônes sans libellé), ouvrait un panneau toujours intitulé « Jelly Text », et plaçait le fichier JSON avant l’image. Sur l’écran étroit, la barre ne tenait pas dans la page. Les cartes recette restaient beiges dans une capture prise avant le rechargement des styles.

Ce lot ne redessine pas ces écrans. Il qualifie le rafraîchissement déjà en place et corrige la perte de focus à la fermeture. `src/input.ts` écoute `keydown` en capture sur `window` et, via `input.onEscape` dans `src/runtime.ts`, envoie `openPanel: null` avant le handler Escape du shell. Le panneau est donc déjà fermé quand le shell voudrait rendre le focus : `document.activeElement` devenait `BODY`. Le clic sur la croix, lui, rendait le focus à Exporter.

`applyPanel` dans `src/ui/shell.ts` détecte maintenant le passage ouvert → fermé. Si le focus est encore dans le panneau avant `hideFromTabOrder`, il revient à l’élément de la barre qui a ouvert le panneau, sinon au bouton Réglages. Si un autre bouton de la barre a déjà le focus, il le garde. Le handler du shell conserve son ordre : menu des sections, puis `onEscape` (ajout, aide, brouillons, transactions de matière, lumière et moteur), puis fermeture.

Résultat attendu : Escape depuis Fermer, ou depuis un champ du panneau, ramène à Exporter quand c’est Exporter qui a ouvert. La sélection ne change pas. Les cartes recette calculées ne sont plus beige.

## Parcours avant / après

Les fichiers `01` à `04` sont les captures d’avant. Les fichiers `11` à `14` sont les captures finales de ce lot, enregistrées depuis Chrome 153 headless sur la page réelle, puis relues.

### 1. Studio fermé

Avant, `artifacts/ui-refresh-2026-09-26/01-before-canvas.png` : barre flottante d’icônes, sans marque ni bouton Exporter. La scène JELLY occupe le plateau.

Après, `11-final-canvas.png`, viewport 1280×720 : marque « Jelly Text », composition « JELLY », outils Déplacer, Malaxer et Explorer lisibles, Ajouter et Exporter en bout de barre. `documentElement.clientWidth` et `scrollWidth` valent 1280. La barre et le futur panneau ne se recouvrent pas tant que le panneau est fermé. La scène reste visible.

### 2. Ajouter

Avant, `02-before-add.png` : le popover « Ajouter à la scène » est centré, avec texte, goutte, mascotte, bloc et rampe. Pas d’accès direct à l’export.

Après, `12-final-add.png` : le même popover s’ouvre depuis Ajouter, ancré à droite, sans couvrir toute la scène. Escape le ferme et rend le focus à `open-add`. Les clics sur le chrome n’ont envoyé aucun `pointerdown` au canevas (`window.__canvasHits` resté à 0).

### 3. Réglages, section Matière

Avant, `03-before-settings.png` : le panneau s’intitule « Jelly Text », les sections sont des icônes, les cartes recette sont beiges, Gelée plus foncée.

`07-after-settings.png`, capturée avant le rechargement complet des modules, montrait encore Gelée beige. Les règles de fin de `src/style.css` étaient déjà présentes. Aucune règle supplémentaire n’a été ajoutée.

Après, `13-final-matiere.png` : titre et `aria-label` « Matière », onglets nommés en deux rangées, scène encore large à gauche (viewport réservé 876×638). La couleur calculée de `.recipe-card` est `rgb(255, 254, 251)`, soit `#fffefb`, bordure `rgb(222, 223, 213)`. Gelée sélectionnée est vert très clair, plus beige. Quatre cartes sont présentes.

### 4. Export

Avant, `04-before-export.png` : l’onglet export est une icône, « Fichier » et le JSON arrivent avant « Export image », et le bouton d’image est sous le pli.

Après, `14-final-export.png` : bouton Exporter dans la barre (`aria-expanded` vrai quand la section est ouverte). Le panneau s’intitule Export. Les titres dans l’ordre sont Export, Export image, Animation, Fichier de composition. Le bouton « Exporter l’image » est vert `rgb(51, 69, 44)`, rectangle 126×44, sommet à y = 577 dans un viewport de 720, donc visible sans défiler. Le texte affiche « Image PNG · 1080 × 1080 px ». Cet affichage ne prouve pas qu’un fichier a été écrit sur le disque.

## Fichiers modifiés dans ce lot

- `src/ui/shell.ts` — restauration du focus lors d’une fermeture externe.
- `scripts/verify-ui-shell.ts` — fermeture par `dispatch({ type: "openPanel", panel: null })` depuis un second bouton, et absence de vol de focus.
- `docs/verification/ui-refresh-2026-09-26.md` et `docs/grok/retour-ui-refresh-2026-09-26.md`.
- Captures `artifacts/ui-refresh-2026-09-26/11-final-*.png` à `21-final-*.png`.

`src/ui/toolbar.ts`, `src/ui/chrome.ts`, `src/ui/image-export-dialog.ts` et `src/style.css` n’ont pas été retouchés ici. Le correctif n’a pas nécessité `src/runtime.ts` ni `src/input.ts`.

## Commandes

| Job Portly | Commande | Résultat |
| --- | --- | --- |
| `tmp_64f47d43` | `verify-ui-shell.ts`, `verify-ui-toolbar.ts`, `verify-ui-a11y.ts` | exit 0. Shell 45 assertions, toolbar 27, accessibilité 36. |
| `tmp_be633e6d` | `npm run check` | exit 0. Tests, `tsc`, build Vite, `verify-dist` (2 assets, URL relatives). |

Vite signale un chunk `dist/assets/index-BIvQbMPb.js` de 1 222,58 kB. C’est l’avertissement de taille déjà connu, pas une optimisation réussie.

Le test MiniDOM nouveau ouvre Export depuis un bouton « Exporter » distinct de Réglages, place le focus dans le panneau, ferme par dispatch direct, et attend le focus sur Exporter. Une seconde fermeture, alors que « Déplacer » a le focus, le laisse sur Déplacer. La sélection `initial-blob` reste en place. Le handler clavier du shell n’est pas utilisé pour cette fermeture.

## Vérifications dans Chrome, distinctes du MiniDOM

Chrome 153.0.8010.54, lancement headless dédié, profil temporaire, page `http://127.0.0.1:5273/`. Ce n’est pas le navigateur de l’utilisateur : ses dimensions n’ont pas été modifiées. L’aide au premier lancement était ouverte ; elle a été fermée par « Compris » avant les captures du studio.

Jobs `tmp_ab7a6787` (parcours visuel) et `tmp_2bf1f990` (clavier). Le premier s’est terminé sur une assertion mal posée : le focus était lu après un changement de section, alors que le shell ne déplace le focus vers Fermer qu’à l’ouverture depuis un panneau fermé. Le second rejoue la reproduction réelle.

Observé dans Chrome :

- Depuis un panneau fermé, le clic sur Exporter ouvre Export et place le focus sur Fermer.
- Escape depuis Fermer ferme le panneau et laisse le focus sur `open-export`.
- Escape depuis le champ `export-size` fait de même.
- Avec le focus sur Déplacer, Escape ferme le panneau et laisse le focus sur Déplacer.
- Le titre du bouton Dupliquer reste « Sélectionner au moins un objet à dupliquer. » avant et après. La scène d’accueil n’a pas d’objet sélectionné ; ce n’est pas l’assertion MiniDOM sur `initial-blob`.
- Escape ferme l’aide et ne rouvre pas le panneau.
- 1280×720 : pas de chevauchement barre / panneau, scène visible à côté.
- 390×844 : `clientWidth` et `scrollWidth` à 390, disposition `sheet`. Ajouter et Exporter restent dans l’écran. Le rail d’outils défile (`scrollWidth` supérieur à sa largeur). La feuille Matière s’ouvre, le menu des sections passe à Lumière, les préréglages et le curseur d’azimut sont visibles dans la feuille. L’export image reste atteignable. Captures `15` à `20`.
- 900×720 : pas de débordement de page, disposition `side`, Ajouter et Exporter présents. Les libellés d’outils sont masqués par la règle existante entre 801 et 1190 px. La capture `21-final-mid-canvas.png` montre le rail déjà défilé. La console n’a pas d’exception de page. La seule requête en échec est `GET /favicon.ico` en 404.

## Limites

- Pas de téléphone physique, pas de geste tactile réel.
- Pas d’audit d’accessibilité complet, pas de comparaison chiffrée avec d’autres applications.
- Le parcours n’a pas réexporté de PNG ni vérifié un fichier sur disque.
- La sélection réelle n’a pas été exercée : la scène d’accueil n’en a pas.
- À 390 px, ouvrir Réglages, ouvrir le menu des sections, puis Escape ferme toute la feuille et le focus tombe sur `BODY`. Le handler du shell fermerait seulement le menu. La cause est hors de ce lot : `input.onEscape` dans `src/runtime.ts` envoie `openPanel: null` pendant la capture sur `window`, avant le listener du menu. Aide, brouillons et transactions n’ont pas été réécrits. L’aide, elle, se ferme encore parce que le runtime appelle `closeHelp()` avant ce dispatch. Les tests MiniDOM du menu restent verts, car ils n’installent pas cet écouteur.
- Le personnage, son visage et le moteur n’ont pas été modifiés.

## Pistes, non implémentées

1. Alléger l’accueil gestuel. La carte d’aide s’ouvre encore à la première visite et couvre le studio avant toute action.
2. Éditorialiser la galerie de scènes, au-delà de la liste actuelle dans l’onglet Scènes.
3. Simplifier les réglages avancés du moteur, aujourd’hui encore présents dans Matière et dans Debug.
