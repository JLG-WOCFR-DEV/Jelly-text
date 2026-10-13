# Retour — finition du rafraîchissement studio — 26 septembre 2026

## Résumé

Le studio servi par `Jelly Text/dev` (`http://127.0.0.1:5273/`) affiche la barre nommée, le panneau titré selon sa section, l’image d’export avant le fichier JSON, et des cartes recette blanc cassé. Escape depuis Fermer ou depuis un champ d’export rend le focus au bouton Exporter. `npm run check` se termine à 0. Ce n’est pas une refonte complète, ni une mise à niveau mesurée face à d’autres applications.

HEAD inchangé : `573d35825faa7437326d601eda87198c43485ce6`, branche `codex/grok-g10-a11y`. Pas de commit.

## Changements de ce lot

`src/ui/shell.ts` : quand le panneau passe d’ouvert à fermé et que le focus est encore dedans, `applyPanel` le rend à l’initiateur dans la barre. Un bouton de barre déjà focalisé le conserve. L’ordre du handler Escape du shell n’a pas changé.

`scripts/verify-ui-shell.ts` : fermeture par `openPanel: null` sans passer par ce handler, depuis un second bouton, plus le cas où Déplacer a déjà le focus.

Aucun autre fichier de production. Les styles de fin de `src/style.css` suffisent : la couleur calculée de `.recipe-card` est `rgb(255, 254, 251)`.

## Résultats

- Portly `tmp_64f47d43`, exit 0 : shell 45 assertions, toolbar 27, accessibilité 36.
- Portly `tmp_be633e6d`, `npm run check`, exit 0. L’avertissement Vite sur le chunk de 1 222 kB reste un avertissement.
- Chrome 153 headless, profil dédié : Escape depuis Fermer et depuis `export-size` revient à `open-export`. Escape avec le focus sur Déplacer ne le déplace pas. Les clics du chrome n’atteignent pas le canevas. À 390×844 la page ne déborde pas, Ajouter et Exporter restent visibles, le rail défile, la feuille passe de Matière à Lumière. À 900×720, pas de débordement de page.

Détail et captures : `docs/verification/ui-refresh-2026-09-26.md`.

## Captures

Nouvelles, dans `artifacts/ui-refresh-2026-09-26/` : `11-final-canvas.png`, `12-final-add.png`, `13-final-matiere.png`, `14-final-export.png`, puis mobile `15` à `20` et largeur 900 `21-final-mid-canvas.png`. Les fichiers `01` à `10` n’ont pas été remplacés. `13` remplace la lecture de `07`, où Gelée était encore beige.

## Blocages

Escape sur le menu des sections, à 390 px, ferme toute la feuille et laisse le focus sur `BODY`. `src/runtime.ts` envoie `openPanel: null` en capture, avant le menu. Ces fichiers étaient hors périmètre ; la reproduction est dans la note de vérification. L’aide se ferme encore correctement.

`/favicon.ico` répond 404. Aucune exception de page pendant le parcours.

## Suites possibles

Accueil gestuel plus léger, galerie de scènes plus éditoriale, réglages moteur avancés plus simples. Rien de cela n’est livré ici.
