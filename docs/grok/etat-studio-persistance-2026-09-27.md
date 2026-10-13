# État — persistance du studio — 27 septembre 2026

Branche `codex/grok-g10-a11y`, HEAD `573d358`. Serveur réutilisé : `Jelly Text/dev`, `http://127.0.0.1:5273/`. Pas de commit. U8 et U9 sont terminés. Pas de lot U10.

## U8

Parcours Chrome terminé, profil temporaire, Portly `tmp_447808f2`, exit 0.

Le bouton « Enregistrer cette composition » place le focus visible sur le nom et n’enregistre plus tout seul. La copie « Étude gelée — test U8 » revient après rechargement, s’ouvre, se duplique, se renomme, se filtre, se supprime et se restaure avec Annuler. Le focus va sur Annuler, puis sur la ligne restaurée. L’aller-retour JSON v1 conserve les champs sérialisés comparés. Un fichier de version 99 et un JSON malformé affichent une erreur et laissent la composition en place.

Correctifs : `src/ui/chrome.ts` (focus du nom), `src/ui/library-panel.ts` (focus après suppression, une fois le verrou relâché). Le test MiniDOM `verify-ui-library` couvre ce second point (62 assertions).

Quota et stockage indisponible : seulement les tests simulés de `verify-ui-save`. Pas provoqués dans le navigateur.

## U9

Annulation réelle observée. Portly `tmp_9bd4f8ca`, exit 0. À 55 ms le bouton Annuler était disponible (`Export de l’image…`), le clic a donné `Export annulé.` sans fichier. L’export suivant a produit `cancel-attempts/jelly-2160.png`, 2160×2160, signature PNG, statut `Téléchargement lancé · jelly-2160.png`. La scène est restée `JELLY`. Aucun changement de `image-export-dialog.ts`.

## Validation

`npm run check`, Portly `tmp_30d92b1b`, exit 0. Avertissement de taille Vite connu (`dist/assets/index-BJZce50d.js`, 1 228,29 kB). Aucun source n’a changé depuis : la suite n’a pas été relancée.

## Relecture des fichiers

Portly `tmp_c98eb0f7`, exit 0, lecture seule. `premier-export.json` et `downloads/retour-2/Étude gelée — test U8.json` ont les mêmes champs comparés (3 485 octets, 6 objets, aucune clé de vitesse). `cancel-attempts/jelly-2160.png` : signature PNG, IHDR 2160×2160, 797 153 octets. `Jelly Text/dev` répond 200 sur `http://127.0.0.1:5273/`. Pas de nouveau parcours Chrome.

## Suite — Annuler l’export d’animation

Le bouton désactivé restait visible au repos. Il est maintenant caché et `inert` tant qu’aucun export n’est en cours, puis le focus revient sur « Exporter les images · 30 fps » s’il était dessus. MiniDOM `verify-ui-animation`, 42 assertions, Portly `tmp_358a6154`, exit 0. Chrome dédié `tmp_6f803f10`, exit 0 : caché à 1280 et à 390, absent de la tabulation. `npm run check`, Portly `tmp_561b98f5`, exit 0. Chunk `dist/assets/index-CpelRr-O.js`, 1 228,40 kB, avertissement Vite connu.

## Annulation réelle d’un export d’animation

Deux essais, clip d’environ 753 ms, scène `JELLY`. Portly `tmp_1f76bf53`, exit 0. Aucun ralentissement.

Essai 1 : à 69 ms, Annuler visible (117 px, « Capture en cours… »). Clic. Statut « Export annulé. Aucune nouvelle archive complète. », aucun fichier pour cette requête, focus revenu sur « Exporter les images · 30 fps », bouton d’export de nouveau actif.

Essai 2 : export mené au bout. `animation-cancel/jelly-animation.zip`, signature ZIP `504b0304`, 5 126 141 octets. Statut « Export terminé · 24 images · 753,4 ms · 1080 × 788 px · 30 images/s ». Ensuite : Lecture, « Lecture arrêtée. », retour au début, scène toujours `JELLY`. `jelly-gestes.json` est un `jelly-clip` v1, `loop: false`.

## G16 — lecture

Pause pendant la lecture, formats affichés et scène modifiée : `docs/verification/g16-animation.md`. Portly `tmp_7ca34520` et `tmp_ed868fdd`, exit 0. Lire après un refus de retour au début laisse le texte `JE`.

Reste hors de cette passe : téléphone physique, lecteur d’écran.
