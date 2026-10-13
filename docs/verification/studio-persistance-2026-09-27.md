# Vérification — persistance du studio — 27 septembre 2026

Branche `codex/grok-g10-a11y`, HEAD `573d358`. Chrome 153 headless, profil temporaire sous `/tmp`, jamais le profil de l’utilisateur. Serveur réutilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`. Pas de commit, pas de purge IndexedDB, pas de fichier dans les Téléchargements personnels.

Trois couches sont distinctes. MiniDOM exécute `verify-ui-save`, `verify-ui-library` et `verify-ui-export`. Le service de stockage y est simulé (quota, IndexedDB absent). Le navigateur réel est le parcours ci-dessous.

## U8 — bibliothèque et fichier

Parcours réussi : Portly `tmp_447808f2`, `node` du script de recette, exit 0. Les passages précédents ont montré les défauts, puis ont été repris sur un profil vide.

### État vide et enregistrement

Bibliothèque vide : statut « Aucune composition enregistrée. », état vide visible, message de filtre caché. Les deux ne sont pas affichés ensemble.

Avant correctif (`tmp_4a634ea1`) : « Enregistrer cette composition » enregistrait aussitôt sous le nom courant « JELLY », et le focus tombait sur `BODY`. Après correctif, dans `src/ui/chrome.ts`, le même bouton fait `focus({ focusVisible: true })` puis `select()` sur le nom, sans cliquer sur Enregistrer. Observé : focus `save-name`, contour `solid`, zéro ligne, statut toujours « Le JSON v1 ne conserve pas toutes les vitesses physiques instantanées. » Capture `01b-name-focus.png`.

La copie a ensuite été nommée « Étude gelée — test U8 » et enregistrée par « Enregistrer une copie ». Statut « Composition enregistrée dans ce navigateur. », une ligne à ce nom, état vide et filtre sans résultat tous deux cachés. La section dit déjà que la bibliothèque est dans ce navigateur et que les vitesses instantanées ne sont pas sauvegardées.

### Rechargement

Rechargement complet dans le même profil. La ligne « Étude gelée — test U8 » est revenue. L’ouverture par le bouton de la ligne a donné « Composition ouverte. » et le nom d’outil « Étude gelée — test U8 ».

### Dupliquer, filtre, supprimer, Annuler

Dupliquer puis renommer la copie en « Étude gelée — test U8 copie » laisse les deux lignes. Le filtre `copie` montre une ligne, statut « 2 compositions · 1 affichée », sans l’état vide. Le filtre `rien-de-tel` montre « Aucune composition ne correspond à ce filtre. », et l’état vide reste caché.

La suppression de cette copie retire la ligne et propose « Annuler la suppression ». Annuler la remet. Aucune autre composition n’a été effacée. Le premier essai de renommage avait échoué à cause de l’ordre du script (clic avant la saisie), pas à cause du panneau.

Focus. Avant le correctif de timing, le bouton supprimé était retiré pendant que le verrou de stockage désactivait encore Annuler : Chrome laissait le focus sur `BODY`. `library-panel.ts` mémorise la cible et l’active après la libération du verrou, une fois le bouton réactivé. Observé ensuite : focus `library-undo`, puis `library-open` sur la ligne restaurée. Le test MiniDOM `verify-ui-library` affirme ces deux cibles (62 assertions, Portly `tmp_8f051bbd`, exit 0).

### JSON

Export par le bouton visible « Exporter la composition », dossier `artifacts/studio-persistance-2026-09-27/downloads/retour-2/`. Fichier lu tel quel : `Étude gelée — test U8.json`, 3 485 octets. Copie octet pour octet : `premier-export.json`.

Schéma : `format` `jelly-text`, `version` 1, nom « Étude gelée — test U8 », `text` `JELLY`, 6 objets `blob`, `J`, `E`, `L`, `L`, `Y`. Moteur `hybrid`, qualité `auto`, fusion `contact`, sol `wood`, lumière `soft`, profil labo `light`. Paramètres d’objet : `softness`, `adhesion`, `melt`, `preserveLetters`. Aucune clé `vx`, `vy`, `vz`, `velocity` ou `angular`.

Champs comparés après import, identiques : `format`, `version`, `name`, `text`, `engine`, `quality`, `fusionMode`, `floor`, `labProfile`, `light`, `defaults`, et pour chaque objet `id`, `char`, `flavor`, `recipeId`, `mascot`, `prop`, `geometry`, `parameters`. Positions, caméra, `cursorX` et vitesses ne font pas partie de cette identité. Le contrat v1 n’écrit pas les vitesses. Les positions peuvent bouger avec la simulation.

Aller-retour : chargement de la scène « Gelée seule », puis import du fichier téléchargé par le vrai contrôle fichier. Statut « Composition chargée depuis le fichier. », nom restauré. Second export, même nom de fichier réécrit sur disque, mêmes champs comparés (6 objets, mêmes caractères).

### Import invalide

Fichiers synthétiques locaux, non envoyés ailleurs :

- `invalid-version.json` : `{"format":"jelly-text","version":99}`. Statut « Version de scène incompatible. Cette application lit la version 1. » Nom inchangé.
- `invalid-malformed.json` : `{ pas du json`. Statut « Le fichier ne contient pas un JSON valide. » Nom inchangé, bouton « Importer un fichier » encore actif. Capture `05-import-error.png`.

### 390×844 et clavier

À 390 px la barre d’onglets est `hidden` et `inert` (mode feuille). Le parcours ouvre Studio par le menu de section, pas par un onglet de taille nulle. `clientWidth` et `scrollWidth` valent 390. Nom, enregistrement, filtre et actions de ligne sont présents (largeurs 81 à 340 px), hors de `[hidden]`. Capture `06-library-mobile.png`.

Tab depuis le nom atteint, dans l’ordre, Enregistrer, le filtre, Ouvrir, le champ de renommage, Renommer, Dupliquer et Supprimer, pour les deux lignes. Aucun arrêt dans un élément `[hidden]` ou `inert`.

### Quota

Non provoqué dans Chrome : le disque n’a pas été rempli et les droits du navigateur n’ont pas changé. `verify-ui-save` (39 assertions, inclus dans le check) simule un backend plein et un IndexedDB absent. Le statut contient « plein » ou l’indisponibilité du stockage, et le bouton « Exporter la composition » (`save-export-fallback`) devient visible. Ce n’est pas une preuve navigateur.

## U9 — annulation d’un export 2160

Deux essais, scène `JELLY`, grand côté 2160, cadre carré. Portly `tmp_9bd4f8ca`, exit 0. Aucun ralentissement du service.

Essai 1, annulation demandée parce que le contrôle était vraiment là. À 55 ms : phase `exporting`, statut « Export de l’image… » (libellé du runtime, repris par `noteProgress`), Annuler visible, 117 px, non désactivé, « Exporter l’image » désactivé. Clic. À 98 ms : phase `cancelled`, statut « Export annulé. », Annuler caché, « Exporter l’image » de nouveau actif. Aucun fichier pour cette requête. Capture `07-export-cancelled.png`. La scène reste `JELLY`.

Essai 2, export suivant sans annulation. À 57 ms le même état d’export. À 100 ms : « Téléchargement lancé · jelly-2160.png », légende « 2160 × 2160 px · jelly-2160.png ». Fichier `artifacts/studio-persistance-2026-09-27/cancel-attempts/jelly-2160.png`, 797 153 octets, signature `89504e470d0a1a0a`, IHDR 2160×2160. Ce n’est pas le portrait U7 (1215×2160). Il n’a pas été réencodé. La scène reste `JELLY`.

Le test MiniDOM `verify-ui-export` (40 assertions) couvre toujours l’annulation simulée : bouton inactif au repos, phase `cancelled`, texte « annulé ». La fenêtre réelle, elle, a été observée.

`image-export-dialog.ts` n’a pas changé. Le statut en vol affiche le libellé du runtime dès qu’il arrive ; le statut final d’annulation reste « Export annulé. »

## Fichiers de production touchés

- `src/ui/chrome.ts` : le bouton de bibliothèque vide focalise le nom.
- `src/ui/library-panel.ts` : focus sur Annuler, puis sur la ligne restaurée.
- `scripts/verify-ui-library.ts` : les deux assertions de focus.

Aucun changement de `SceneDocument`, du codec, d’IndexedDB, du service de bibliothèque, du format JSON, du rendu, de la matière, du visage ou de la physique.

## Commandes

| Portly | Commande | Code |
| --- | --- | --- |
| `tmp_447808f2` | recette bibliothèque, profil temporaire | 0 |
| `tmp_8f051bbd` | `verify-ui-library` | 0 |
| `tmp_9bd4f8ca` | deux exports 2160, une annulation | 0 |
| `tmp_30d92b1b` | `npm run check` | 0 |
| `tmp_c98eb0f7` | relecture des JSON et du PNG, sans réécriture | 0 |
| `tmp_358a6154` | `verify-ui-animation` | 0 |
| `tmp_561b98f5` | `npm run check` après le bouton d’animation | 0 |
| `tmp_6f803f10` | Chrome, Annuler caché au repos | 0 |
| `tmp_1f76bf53` | Chrome, annulation réelle puis export d’animation | 0 |
| `tmp_34fc8046` | lecture du ZIP et du clip, sans réécriture | 0 |

Le check reconstruit `dist/assets/index-BJZce50d.js` (1 228,29 kB) et `dist/assets/index-C2fD3iDo.css`. L’avertissement de taille Vite est celui déjà connu. Les jobs en échec d’autres projets ne font pas partie de ce résultat. À cette relecture, aucun source n’avait changé, donc `npm run check` n’avait pas été relancé. Le passage suivant, sur le bouton d’animation, l’a relancé.

La relecture confirme que `premier-export.json` et `downloads/retour-2/Étude gelée — test U8.json` portent les mêmes champs comparés, et que `cancel-attempts/jelly-2160.png` est un PNG 2160×2160 de 797 153 octets. Dans le journal de recette, `empty` / `nomatch` ne veulent pas toujours « visible » : après enregistrement, `true` signifie `.hidden`. Le cas sans résultat, lui, enregistre le message de filtre comme visible (`hidden === false`) et l’état vide comme caché.

Résidus de passages intermédiaires, utiles comme trace et non comme preuve finale : `downloads/Étude gelée — test U8.json` (premier schéma lu), `downloads/retour/`, et `downloads/downloads.html (1).crdownload` (partiel Chrome, en-tête `Cr24`, pas une composition).

## Suite — bouton d’annulation d’animation

Au repos, « Annuler l’export » restait désactivé mais visible. `src/ui/animation-panel.ts` le cache et le marque `inert` tant que `cancelOperation` n’a rien à interrompre. Si le focus était sur ce bouton au moment où l’export se termine, il passe à « Exporter les images · 30 fps ».

MiniDOM : `verify-ui-animation`, 42 assertions, Portly `tmp_358a6154`, exit 0. Le cas « export en cours » y rend le bouton visible, actif, puis le retire après annulation.

Chrome headless, profil temporaire, Portly `tmp_6f803f10`, exit 0. Section Export, simulation libre : bouton caché, largeur 0, hors tabulation. Même constat à 390×844. Captures `09-animation-cancel-idle.png` et `10-animation-cancel-idle-390.png`.

### Annulation réelle

Deux essais au plus, clip enregistré environ 700 ms dans l’interface, scène `JELLY`. Portly `tmp_1f76bf53`, exit 0. Aucun ralentissement du service, aucun changement de `animation-panel.ts` pour cette preuve.

Essai 1, Annuler cliqué parce qu’il était là. À 69 ms : panneau `exporting`, statut « Capture en cours… », bouton large de 117 px, export désactivé. Après le clic : « Export annulé. Aucune nouvelle archive complète. », Annuler caché, export de nouveau actif, focus `animation-export`. Aucun fichier nouveau. Capture `animation-cancel/02-attempt.png`.

Essai 2, sans annulation. À 70 ms le même état d’export. À 919 ms : « Export terminé · 24 images · 753,4 ms de simulation · 1080 × 788 px · 30 images/s. Archive ZIP : 5 126 141 octets. » Fichier `animation-cancel/jelly-animation.zip`, signature `504b0304`, 5 126 141 octets, non réencodé. La scène reste `JELLY`.

Lecture ensuite : mode « Lecture », arrêt « Lecture arrêtée. », retour au début, enregistrement toujours prêt. `jelly-gestes.json`, téléchargé à l’arrêt de l’enregistrement : `jelly-clip` version 1, 753,4 ms, 3 événements, `loop` faux.

Relecture des fichiers : Portly `tmp_34fc8046`, exit 0.

`npm run check`, Portly `tmp_561b98f5`, exit 0. Chunk `dist/assets/index-CpelRr-O.js`, 1 228,40 kB. Avertissement de taille Vite inchangé dans son rôle.

## Hors de cette passe

Téléphone physique. Lecteur d’écran. Ce n’est pas une certification, ni une comparaison avec un autre produit.
