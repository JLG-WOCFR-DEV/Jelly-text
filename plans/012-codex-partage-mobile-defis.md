# 012 — Partage, téléphone et défis, confiés à Codex

17 octobre 2026. Ce plan exécute la [feuille de route 011](011-feuille-de-route.md). Claude a livré la partie la plus dure : la chimère enregistrée dans la composition et la vidéo WebM ([recette](../docs/verification/video-chimere-2026-10-17/README.md)). Codex fait le reste : sept lots bornés, **dans l'ordre**, un commit par lot.

## Point de départ

- Branche `codex/grok-g10-a11y`, à jour sur `origin`. `npm run check` est vert.
- Recettes navigateur à garder vertes à chaque lot : `scripts/review-ergonomie.mjs`, `review-play-first.mjs`, `review-salon-basin.mjs`, `review-chimere.mjs`, `review-video-chimera.mjs`.
- À lire d'abord : `AGENTS.md`, `DESIGN.md`, ce plan, le [plan 010](010-ergonomie-codex.md) (règles et style), puis les recettes `docs/verification/*-2026-10-17/README.md`.

## Règles

1. **Lecture seule**, sauf mention contraire dans un lot : `src/physics/*`, `src/sdf/*`, `src/engines/*`, `src/input.ts`, `src/app/controller.ts`, `src/app/scene.ts`, `src/app/types.ts`, `src/services/video.ts`. Si un lot semble exiger d'y toucher, **s'arrêter**, le noter dans la recette et ne pas contourner.
2. **Un lot, un commit**, message en français dans le style de `git log`, terminé par la ligne d'attribution de l'agent. **Pas de push** : le propriétaire pousse. Aucune GitHub Action, aucun service payant, aucune nouvelle dépendance npm.
3. **Portly** pour toute commande (voir `AGENTS.md`) : `job_id="$(portly temp '<commande>' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"` puis `portly wait "$job_id"`. Réutiliser le serveur géré `Jelly Text/dev` (port 5273).
4. **Déterminisme.** Relecture, export et annulation ne doivent ni déclencher de défi, ni d'annonce, ni de vibration. Seule la session en direct le fait, derrière `liveCompanion()` dans `src/runtime.ts`.
5. **Compatibilité.** Les compositions, brouillons et clips existants se chargent sans changement. Aucun nouveau champ de document dans ce plan.
6. **Mouvement réduit et transparence réduite** respectés partout ; cibles tactiles ≥ 44 px ; textes en français, tutoiement, sans jargon (liste du plan 010, règle 11).
7. **Fin de lot** :
   - `npm run check` vert ;
   - une recette Chrome réelle (Playwright `channel: 'chrome'`, `headless: false`), avec captures, dans `docs/verification/<sujet>-<date>/` ;
   - un `README.md` de recette qui sépare **implémenté**, **vérifié dans le navigateur** et **testé sur CPU** ;
   - la ligne d'état mise à jour en bas de ce plan.

---

## Lot 0 — Accessibilité : annonces, couleurs au clavier, focus lisible

**Fichiers.** Nouveau `src/ui/announcer.ts`, plus `src/ui/chrome.ts`, `src/ui/color-menu.ts`, `src/ui/editor-shortcuts.ts`, `src/style.css`, `src/ui/help.ts`. Dans `src/runtime.ts` : **uniquement** des appels `ui?.announce(...)`.

**Annonces vocales.**
- `mountAnnouncer()` crée une région `aria-live="polite"` visuellement masquée (`.visually-hidden`, `data-testid="announcer"`) et expose `say(text)`.
- `say` vide la région puis écrit le texte au cadre suivant, pour qu'un même message répété soit relu. Entre deux annonces différentes, au moins 1,5 s ; un texte identique dans les 3 s est ignoré.
- Méthode `announce(text)` ajoutée au handle de `mountChrome`.
- Le runtime appelle `announce`, en direct seulement, dans ces cas :
  - un défi réussi : le texte du toast, « Défi réussi · … » ;
  - une greffe : « La lettre fait maintenant partie de la mascotte. » ;
  - un arrachage : « La lettre est détachée. » ;
  - l'entrée en Incarner : « Tu incarnes la mascotte. Échap pour revenir. » ;
  - la fin de la vidéo : « Vidéo prête. »
- Le toast visuel existant ne change pas.

**Couleurs au clavier.**
- Touche **C** hors des champs (`editableKeyboardContext` de `src/input.ts`, à importer sans modifier ce fichier) : si un seul objet est sélectionné, ouvre le menu de couleurs.
- Le menu s'ouvre centré horizontalement, sous la barre d'outils, avec le titre « Couleur · J ». Ajouter `colorMenu.openAt(label, flavor, "center")` ou équivalent dans `color-menu.ts`.
- Sans sélection : l'annonce « Sélectionne une forme pour changer sa couleur. »
- Ajouter la ligne d'aide « C : couleur de la forme sélectionnée » dans l'entrée « Clic droit » de `help.ts`.

**Focus lisible sur le verre.**
- `:focus-visible` sur tous les contrôles des surfaces en verre : contour de 2 px `var(--studio-accent)`, décalé de 2 px.
- Ajouter un anneau blanc extérieur (`box-shadow: 0 0 0 4px rgba(255,255,255,.9)`) pour que le contour reste visible sur le salon.
- Vérifier que le contour n'est pas rogné (le défaut visible sur le bouton Réglages dans `docs/verification/chimere-verre-2026-10-17/05-echec.jpg`) : retirer l'`overflow` qui coupe, ou utiliser `outline-offset` négatif dans la barre.

**Tests CPU** (nouveau `scripts/verify-announcer.ts`, ajouté à `test`) :
- un message répété dans les 3 s n'est dit qu'une fois ;
- deux messages différents sont espacés ;
- `dispose` retire la région.

Étendre `verify-ui-help.ts` (ligne C).

**Recette** `scripts/review-a11y-live.mjs` :
- un défi réussi met le texte dans `[data-testid="announcer"]` ;
- C sur une lettre sélectionnée ouvre le menu de couleurs ; Échap le ferme et rend le focus ;
- une capture du focus visible sur trois contrôles en verre.

---

## Lot 1 — Partager la vidéo et l'image

**Fichiers.** Nouveau `src/ui/share-sheet.ts`, plus `src/ui/video-panel.ts`, `src/ui/image-export-dialog.ts`, `src/ui/chrome.ts`, `src/style.css`.

**Spécification.**
- Quand une vidéo est prête (`video-panel.ts`, fonction `save`), ne plus télécharger tout de suite. Ouvrir une **feuille de partage** en verre (`role="dialog"`, `aria-modal="true"`, `data-testid="share-sheet"`), qui contient :
  - un aperçu `<video controls muted playsinline loop>` de l'objet `URL.createObjectURL(blob)`, révoqué à la fermeture ;
  - **Partager** (`data-testid="share-native"`), visible seulement si `navigator.canShare?.({ files: [file] })` est vrai. Il appelle `navigator.share({ files: [file], title: "Jelly Text" })`. Un `AbortError` (partage annulé) n'est pas une erreur ;
  - **Télécharger** (`data-testid="share-download"`), qui appelle le `download` existant ;
  - **Fermer**, plus Échap et un clic sur le voile.
- Même feuille pour le PNG d'`image-export-dialog.ts` : aperçu `<img>`, mêmes boutons. Le bouton actuel « Télécharger » du dialogue d'image ouvre la feuille au lieu de télécharger directement.
- Le focus arrive sur Partager, ou sur Télécharger en l'absence de partage natif, et revient à l'élément d'origine à la fermeture. La tabulation reste dans la feuille.
- Nom de fichier : `jelly-video.webm` (ou `.mp4`) et le nom PNG existant.

**Tests CPU** (`scripts/verify-share-sheet.ts`, faux DOM comme `verify-ui-help.ts`) :
- sans `navigator.canShare`, le bouton Partager est absent ;
- avec, `navigator.share` reçoit un `File` du bon type ;
- `AbortError` laisse la feuille ouverte sans message d'erreur ;
- l'URL d'aperçu est révoquée à la fermeture.

**Recette** `scripts/review-share.mjs`. Desktop Chrome n'a pas toujours `navigator.share` : stub-le avec `page.addInitScript` qui enregistre l'appel. Filmer 2 s, puis vérifier l'aperçu (capture) ; Partager reçoit bien un fichier WebM ; Télécharger donne un fichier de plus de 20 Ko. Même parcours pour le PNG.

---

## Lot 2 — Joystick analogique sur écran tactile

**Fichiers autorisés pour ce lot.**
- `src/explore.ts` : ajout seulement, sans rien changer à l'existant.
- `src/ui/explore-pad.ts`.
- `src/runtime/explorer-session.ts` : uniquement `applyExploreIntent`.
- `src/style.css`.

**Spécification.**
- Dans `explore.ts`, ajouter à `ExploreInput` la méthode `setStick(x: number, y: number)`. Elle borne le vecteur à une longueur de 1, applique une zone morte de 0,12 et l'expose dans `buttons()` par un champ optionnel `stick?: { x: number; y: number }`.
- Dans `explore.ts`, ajouter `stickWalk(stick, cameraForwardX, cameraForwardZ)`. Elle renvoie le vecteur monde, comme `walkVector` mais analogique : son module va de 0 à 1.
- Dans `applyExploreIntent`, si `buttons.stick` existe, l'utiliser à la place de `walkVector`. `running` est vrai quand le module dépasse 0,85 ou que Courir est maintenu. Le moteur reçoit déjà `control.x/z` flottants : vérifier dans `mascot-control.ts` (lecture seule) que des valeurs plus petites que 1 donnent une marche plus lente. Si ce n'est pas le cas, s'arrêter et le noter.
- Dans `explore-pad.ts`, avec un écran tactile, remplacer la croix par un **stick** :
  - un disque de 120 px de diamètre et une pastille de 52 px ;
  - `pointerdown` capture le pointeur, `pointermove` déplace la pastille (bornée au rayon) et appelle `onStick(x, y)` ;
  - le relâchement, l'annulation, la perte de capture et le changement d'onglet remettent la pastille au centre et `(0, 0)`.
  - Sauter reste un bouton de 64 px à droite. Courir disparaît (pousser au bord court) ; garder `explore-run` dans le DOM, masqué, pour les tests existants.
- Le clavier et les lecteurs d'écran gardent les boutons de direction (`explore-forward`…), masqués visuellement mais accessibles (`.visually-hidden`) : l'accessibilité ne régresse pas.
- **Vibration** discrète : `navigator.vibrate?.(12)` au saut et au premier contact d'un meuble atteint par un bond. Seulement si `matchMedia("(any-pointer: coarse)")` est vrai et que le mouvement n'est pas réduit. Elle n'est jamais déclenchée en relecture.

**Tests CPU.**
- Étendre `verify-explore.ts` : `setStick` (zone morte, bornage), `stickWalk` (orientation selon la caméra, module conservé).
- Étendre `verify-ui-explore-pad.ts` : un glisser déplace la pastille et émet `onStick` ; le relâchement remet `(0, 0)` ; une perte de capture aussi.

**Recette** `scripts/review-joystick.mjs`, à 390 × 844 en tactile (`hasTouch: true`) :
- glisser le stick vers le haut pendant 1,5 s fait avancer la mascotte ;
- au bord du stick, elle avance au moins 1,7 fois plus vite qu'à mi-course (mesurer avec `data-mascot`) ;
- relâcher l'arrête ;
- captures.

---

## Lot 3 — Défis du bassin et célébration finale

**Fichiers.** `src/services/challenges.ts` (autorisé pour ce lot), `src/ui/challenges-card.ts`, `src/runtime.ts` (seulement l'instantané transmis au tracker), `src/style.css`, `scripts/verify-challenges.ts`.

**Nouveaux défis**, ajoutés à la suite des sept existants (ids stables) :

| id | Texte | Validé quand, pour la mascotte incarnée |
| --- | --- | --- |
| `swim` | « Nager six secondes » | 6 s **cumulées** de nage (`world.swimming(body)`) dans une session ; ajouter `swimming: boolean` à `ChallengeSnapshot` |
| `haul` | « Sortir de l'eau par la margelle » | un instant de nage suivi, moins de 1 s plus tard, d'un appui sur la margelle (`overCoping` et `basinFootprint`, exportés par `src/physics/water.ts`, avec les pieds à ±6 mm de `BASIN.rim`) |
| `wave` | « Surfer une vague » | nage pendant que la machine est en Houle ou Tempête et que la mascotte monte d’au moins 4 mm en 0,4 s (critère modifié par le propriétaire le 18 octobre, reprise 015) ; ajouter `waveMode` et l'historique nécessaire dans le tracker, sans horloge murale |

**Célébration.**
- Quand le dernier défi est validé : le toast « Tous les défis réussis ! » ; dans la carte, une bannière « Bravo, tu connais tout le salon. » ; une pluie de 24 confettis CSS (particules de couleurs `COLOR_OPTIONS`, 1,6 s, `pointer-events: none`). Absente en mouvement réduit.
- La célébration ne revient qu'après « Recommencer les défis ».
- Le compteur passe à « n / 10 ». Mettre à jour les tests et recettes qui attendent « / 7 ».

**Tests CPU** (`verify-challenges.ts`, avec la vraie physique comme aujourd'hui) :
- `swim` est validé après 6 s cumulées et pas avant ;
- `haul` en nageant vers le bord (le contrôle existant hisse la mascotte sur la margelle) ;
- `wave` dans la scène « Grosses vagues » (houle), mais jamais en eau calme ;
- la célébration est déclenchée une seule fois.

**Recette** `scripts/review-defis-bassin.mjs` : `swim` et `haul` dans « Plongeon au salon », captures du toast et de la carte ; la célébration est forcée en pré-remplissant `jelly-challenges-v1` avec neuf défis, puis en validant le dixième ; capture des confettis.

---

## Lot 4 — Verre allégé quand le rendu peine

**Fichiers.** `src/runtime.ts` (une seule ligne qui pose un attribut), `src/style.css`, nouveau `scripts/verify-glass-lite.ts`.

**Spécification.**
- Le runtime pose `document.documentElement.dataset.glass = "lite"` quand la qualité résolue vaut `eco`. La qualité résolue vient de `resolvedQuality(liveDocument.quality, quality.getSettings())`, déjà calculé dans la boucle d'image. Sinon il retire l'attribut. Il ne réécrit que si la valeur change.
- En CSS, `:root[data-glass="lite"]` remplace `backdrop-filter` par `none` sur toutes les surfaces en verre, et la teinte par une couleur opaque `#fffefb` (`--glass-tint` et `--glass-tint-strong`). Le reflet et le liseré restent.
- La vidéo baisse son débit en Éco : 3 Mbit/s au lieu de 6. Passer une option `videoBitsPerSecond` à `startVideoRecording`. `video.ts` est en lecture seule : si l'option manque, **s'arrêter** et le signaler.

**Tests CPU** : une fonction pure `glassMode(resolved)` exportée d'un petit module, testée.

**Recette** : forcer la qualité Éco dans Réglages → Décor → Qualité. Le `backdrop-filter` calculé de la barre vaut `none` ; capture de la barre opaque. Puis revenir en Auto.

---

## Lot 5 — Envoyer une composition par lien

**Fichiers.** Nouveau `src/services/share-link.ts`, plus `src/ui/chrome.ts` (Studio, section Fichier de composition), `src/main.ts` (lecture du hash au démarrage, avant `readDraft`), `src/style.css`.

**Spécification.**
- `encodeShareLink(document)` : `encodeScene(document)`, compressé avec `CompressionStream("deflate-raw")`, puis encodé en base64url, sans `=`. Elle renvoie `location.origin + location.pathname + "#scene=" + data`. Au-delà de 16 000 caractères, l'erreur « Composition trop grande pour un lien : exporte-la en fichier. »
- `decodeShareLink(hash)` fait l'inverse, puis `decodeScene`, qui valide. Elle refuse proprement un hash corrompu : message, aucun plantage.
- Studio → **Copier le lien** (`data-testid="copy-share-link"`) utilise `navigator.clipboard.writeText`. Si l'accès est refusé, le lien s'affiche dans un champ en lecture seule, sélectionné.
- **Au démarrage**, si `#scene=` est présent :
  - décoder ;
  - afficher une carte en verre « Ouvrir la composition partagée « nom » ? Elle remplacera ta composition actuelle. », avec **Ouvrir** et **Garder la mienne** ;
  - Ouvrir lance `loadScene`, que l'annulation peut défaire ; les deux choix retirent le hash (`history.replaceState`) ;
  - ne **jamais** ouvrir automatiquement une composition reçue par lien.
- La chimère (`graftedTo`) fait le voyage : à vérifier dans la recette.

**Tests CPU** (`verify-share-link.ts`) :
- aller-retour identique, chimère comprise ;
- un hash tronqué est refusé avec un message ;
- un document trop grand renvoie l'erreur prévue ;
- aucun accès réseau.

**Recette** `scripts/review-share-link.mjs` :
1. créer une chimère ;
2. Copier le lien (presse-papiers autorisé dans le contexte Playwright) ;
3. ouvrir ce lien dans un **nouveau contexte**, au stockage vide ;
4. la carte de confirmation apparaît ; Ouvrir ; `data-grafts=1` ;
5. captures.

---

## Lot 6 — Alléger `runtime.ts`, sans changer le comportement

**Fichiers.** Nouveaux `src/runtime/companion-session.ts` (indices, défis et célébration, aujourd'hui des signaux `ui?.cue` et `ChallengeTracker`) et `src/runtime/chimera-sync.ts` (`recordChimera` et les dispatchs `syncGrafts`). Plus `src/runtime.ts`.

**Spécification.**
- Même méthode que les extractions passées (`runtime/explorer-session.ts`, `runtime/replay.ts`) : des ports explicites, aucune variable globale, et `runtime.ts` ne garde que le câblage.
- **Aucun changement de comportement.** Les quatre recettes navigateur et `npm run check` doivent passer sans modifier un seul test existant.
- Nouveau `scripts/verify-companion-session.ts` avec des doubles minimaux, comme `verify-runtime.ts`. Il couvre :
  - un défi en direct ;
  - aucun défi en relecture ;
  - une greffe hors geste, qui donne une transaction « Devenir une chimère » ;
  - une greffe pendant un geste, qui ne donne pas de transaction séparée.

**Acceptation.** `src/runtime.ts` perd au moins 60 lignes.

---

## Ce que Codex ne fait pas

- La physique, les supports, la greffe sur le dessus des meubles, la fusion de deux mascottes : ce sont des travaux de Claude.
- La mesure sur un vrai téléphone et la publication de la démo, réservées au propriétaire.
- Aucun push.

## État

| Lot | État | Commit | Recette |
| --- | --- | --- | --- |
| 0 — Accessibilité | Fait ; annonce vidéo raccordée au lot 1 | f25409d | [a11y-live](../docs/verification/a11y-live-2026-10-18/README.md) |
| 1 — Partage | Fait | ec67838 | [partage](../docs/verification/partage-2026-10-18/README.md) |
| 2 — Joystick | Fait après autorisation : stick tactile, vitesse ×3,95, vibrations directes, Chrome/CPU/check et cinq recettes verts | e5b7ea7 | [joystick](../docs/verification/joystick-2026-10-18/README.md) |
| 3 — Défis du bassin | Fait au seuil autorisé ≥4 mm : trois mascottes positives, eau calme négative, dix défis et célébration ; Chrome/CPU/check et cinq recettes verts | f649f1a | [défis-bassin](../docs/verification/defis-bassin-2026-10-18/README.md) |
| 4 — Verre allégé | Fait après autorisation : verre opaque sans flou en Éco résolu, vidéo 3/6 Mbit/s ; Chrome/CPU/check et cinq recettes verts | 2ad1b2b | [verre-allégé](../docs/verification/verre-allege-2026-10-18/README.md) |
| 5 — Lien de composition | Fait | 1f83eff | [lien-composition](../docs/verification/lien-composition-2026-10-18/README.md) |
| 6 — Alléger le runtime | Fait après fusion : 813 → 747 lignes ; check, 32 assertions CPU, neuf recettes Chrome et joystick verts ; défis ville réussis à la relance inchangée | Ce commit | [runtime-allégé](../docs/verification/runtime-allege-2026-10-18/README.md) |

Bilan de la reprise 015 : [recette consolidée](../docs/verification/015-bilan/README.md), lot F. Le lot 6, alors reporté, est livré après fusion dans la recette ci-dessus.
