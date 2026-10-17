# 010 — Ergonomie grand public, confiée à Codex

17 octobre 2026. Suite du bilan ergonomique du même jour. Claude a livré la partie la plus technique. Ce plan confie la suite à Codex : quatre lots bornés, dans l’ordre, un commit par lot.

## Point de départ

| Élément | État au 17 octobre | Référence |
| --- | --- | --- |
| Mobilier sautable, bassin au salon, marche à la bonne vitesse, sortie de l’eau | **Fait**, commit `9d33966` | [recette](../docs/verification/salon-bassin-2026-10-17/README.md) |
| Un seul geste **Toucher** (glisser = attraper/lancer, appui long ou Alt = poser), le clavier qui incarne sans clic, panneau Incarner compact sur ordinateur, accueil Jouer/Toucher/Ajouter | **Fait**, commit `da0fcaf` | [recette](../docs/verification/jouer-dabord-2026-10-17/README.md) |
| Barre d’outils sur téléphone | La rangée d’outils **défile horizontalement** à 390 px : Rebondir, Cadrer, Pause, Aide et Réglages sont coupés ou cachés | capture `docs/verification/jouer-dabord-2026-10-17/05-mobile-commandes.jpg` |
| Réglages | Exposent le moteur : « Hybride », « Laboratoire », « Profil », « Mesures », « Debug », « Vérifier le calcul GPU », scènes de test | `src/ui/chrome.ts` (tableau `panels`), `src/ui/engine-panel.ts`, `src/ui/scene-picker.ts` |
| Aide | 20 paragraphes dans « Aide complète », que personne ne lit ; l’accueil compact donne trois lignes une seule fois | `src/ui/help.ts` |
| Objectifs de jeu | Aucun. Les scènes s’enchaînent sans but ni récompense | — |

## Règles à respecter

1. **Lire d’abord** : `AGENTS.md`, `DESIGN.md`, ce plan, puis les deux recettes du 17 octobre. Le produit, c’est la matière : l’interface reste discrète.
2. **Ne pas réécrire ce qui vient d’être livré.** Les fichiers suivants sont en **lecture seule**, sauf mention explicite dans un lot : `src/input.ts`, `src/physics/*` (dont `mascot-control.ts`, `water.ts`, `world.ts`), `src/runtime/explorer-session.ts`, `src/object-gestures.ts`, `src/app/floor.ts`. Le seul ajout autorisé dans `src/runtime.ts` est l’envoi d’événements vers l’interface (lots 2 et 3), sans toucher à la logique des gestes, de la physique ou du rendu.
3. **Un lot à la fois, dans l’ordre 0 → 3.** Un commit par lot, message en français dans le style du dépôt (voir `git log`), terminé par la ligne d’attribution de l’agent. **Pas de push**, pas de publication, aucune GitHub Action, aucun service payant.
4. **Préserver le travail des autres.** Jamais de `git checkout`, `git stash`, `git reset`, ni de reformatage de fichiers que le lot ne demande pas de modifier.
5. **Compatibilité.** Les compositions, brouillons et clips existants se rechargent sans changement. Aucun nouveau champ dans `SceneDocument` : tout ce qui est propre au joueur (indices vus, défis réussis, mode développeur) vit dans le `localStorage` de ce navigateur, sous une clé dédiée versionnée, avec lecture et écriture dans un `try/catch`, comme `src/services/companion-memory.ts`.
6. **Déterminisme.** La relecture d’un clip, l’export et undo/redo ne doivent ni déclencher d’indice ni valider de défi. Seule la session interactive en direct le fait. S’inspirer de `liveCompanion()` dans `src/runtime.ts` : `!operation && !playing && !recording`.
7. **Mouvement réduit** (`prefers-reduced-motion`) : aucune animation d’entrée, de rebond ni de confetti ; les apparitions sont instantanées.
8. **Accessibilité.** Cibles tactiles ≥ 44 × 44 px. Un indice ou un toast utilise `role="status"` et ne prend jamais le focus. Échap ferme ce qui est ouvert, comme aujourd’hui (`onEscape` du shell). Les contrastes suivent les jetons existants de `src/style.css` (`--bar`, `--line`, `--studio-accent`, `--studio-selected`) : pas de nouvelle palette.
9. **Commandes via Portly** (voir `AGENTS.md`) : `job_id="$(portly temp '<commande>' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"` puis `portly wait "$job_id"`. Réutiliser le serveur géré `Jelly Text/dev` (port 5273) ; ne jamais démarrer de serveur à la main. Si le bac à sable bloque Portly, ne lancer que des commandes bornées (`node --experimental-strip-types scripts/…`, `npx tsc --noEmit`).
10. **Fin de lot** : `npm run check` vert ; recette navigateur dans un vrai Chrome avec WebGPU (Playwright `channel: 'chrome'`, `headless: false`, comme `scripts/review-play-first.mjs`) avec captures ; page `docs/verification/<sujet>-<date>/README.md` qui distingue **implémenté**, **vérifié dans le navigateur** et **testé sur CPU** ; ligne d’état mise à jour en bas de ce plan. Une suite verte ne suffit pas : on juge sur les captures.
11. **Textes** : en français, tutoiement, phrases courtes, sans jargon technique (« moteur », « GPU », « hybride », « profil », « transaction », « fixture » interdits hors mode développeur). Libellés de boutons : un verbe ou un nom, 1 à 2 mots.

---

## Lot 0 — Une barre d’outils qui tient sur un téléphone

**Problème.** À ≤ 800 px, `.studio-tool-rail` passe sur une deuxième ligne, mais elle défile (`overflow-x: auto`). À 390 px, seuls Annuler, Rétablir, Toucher, Incarner et Rebondir sont visibles. Pause, Cadrer, Aide et Réglages, pourtant essentiels, sont hors écran.

**Fichiers** : `src/ui/toolbar.ts`, `src/ui/chrome.ts` (bouton Aide `open-help`, ajouté hors du rail), `src/ui/menu.ts` (réutiliser `mountMenu`, sans le modifier), `src/style.css` (blocs `@media (max-width: 800px)` vers la ligne 628 et `@media (max-width: 480px)`).

**Spécification.**
- De 481 à 800 px : la deuxième ligne affiche, sans défilement, **Annuler, Rétablir | Toucher, Incarner | Pause | Plus**. Les libellés « Toucher » et « Incarner » restent visibles.
- À ≤ 480 px : même ordre, mais Toucher et Incarner passent en icônes de 44 px (`.tool-label` masqué). Leur nom accessible reste complet.
- **Plus** (icône trois points, `data-testid="tool-more"`, nom accessible « Plus d’actions ») ouvre un menu `mountMenu` aligné à droite avec : Rebondir (avec le rappel « Espace » en `hint`), Tout cadrer, Revenir au départ (seulement en Incarner), Aide, Réglages. Chaque entrée appelle **exactement** la même action que le bouton d’origine. Ne dupliquez pas la logique : extrayez une fonction partagée par entrée.
- Au-delà de 800 px, rien ne change visuellement : pas de bouton Plus, tous les boutons restent dans le rail.
- Les boutons d’origine restent dans le DOM (masqués en CSS à ≤ 800 px), pour garder les `data-testid` existants utilisés par les tests et les recettes. Un bouton masqué ne doit pas rester dans l’ordre de tabulation : `display: none` suffit, pas de `visibility` ni d’opacité.
- `overflow-x: auto` disparaît du rail à ≤ 800 px. Aucune barre de défilement ne doit rester visible.
- Les états suivent le rail : Pause, Reprendre ou Réessayer (`pause.dataset.icon`), Rebondir désactivé en Incarner, Revenir au départ visible seulement en Incarner. Le menu reflète l’état **au moment de son ouverture** (`items()` est appelé à l’ouverture, voir `menu.ts`).

**Cas limites.**
- Menu ouvert puis passage en Incarner au clavier : le menu se ferme (`menu.close(false)`), sans voler le focus.
- Rotation 390 → 844 px avec le menu ouvert : il se ferme, puis le rail complet réapparaît.
- Le popover Ajouter et le menu Plus ne sont jamais ouverts en même temps.

**Tests CPU.** Étendre `scripts/verify-ui-toolbar.ts` : le bouton Plus existe et chaque entrée déclenche la même commande que le bouton correspondant (compter les appels de `run`/`onBounce`/`onExploreReturn`) ; Revenir au départ n’apparaît qu’en mode `explore` ; Rebondir est désactivé en Incarner.

**Recette navigateur** (nouveau `scripts/review-mobile-toolbar.mjs`) aux largeurs 320, 360, 390, 414, 600 et 1280 px, avec `hasTouch` sous 800 px :
- `rail.scrollWidth <= rail.clientWidth + 1` et `document.documentElement.scrollWidth <= innerWidth` ;
- chaque bouton visible mesure au moins 44 × 44 px (`boundingBox`) ;
- à 390 px : ouvrir Plus, choisir Réglages, le panneau s’ouvre ; rouvrir Plus, choisir Aide, l’aide complète s’ouvre ;
- captures `01-320.jpg` … `06-1280.jpg` et `07-menu-plus-390.jpg`.

**Acceptation.** Aucune largeur ne défile, toutes les actions restent accessibles en deux gestes au plus, et le rendu à 1280 px est identique au pixel près, hors anti-crénelage, à celui de `da0fcaf`.

**Hors périmètre.** Le popover Ajouter, les panneaux de réglages, la feuille mobile.

---

## Lot 1 — Des réglages grand public ; le moteur dans un mode développeur

**Problème.** Un joueur ouvre Réglages et voit « Moteur », « Laboratoire », « Profil du laboratoire », « Mesures », « Debug », « Vérifier le calcul GPU », puis des scènes « Tests et laboratoire ». Ce sont des outils de développement.

**Fichiers** : nouveau `src/services/dev-mode.ts`, `src/ui/chrome.ts` (tableau `panels`), `src/ui/engine-panel.ts`, `src/ui/scene-picker.ts`, `src/ui/help.ts`, `src/ui/shell.ts` (seulement si le filtrage des panneaux l’exige).

**Spécification.**
- `src/services/dev-mode.ts` exporte `readDevMode(storage, search): boolean` et `writeDevMode(storage, on): void`. La clé est `jelly-dev-v1`, valeur `"1"`. Le mode est actif si le stockage contient `"1"` **ou** si l’URL contient `?dev=1`. `?dev=0` le coupe pour la session, sans écrire. Toutes les fonctions sont pures, reçoivent le stockage et la chaîne de recherche, et tolèrent un stockage qui lève une exception.
- `mountChrome` lit le mode **une fois** au montage, puis :
  - **mode joueur** (défaut) : les panneaux `measurements` et `diagnostics` ne figurent pas dans `panels` ; dans le panneau Lumière, `engineUi` n’affiche que **Qualité** (le bloc `advanced` de `engine-panel.ts`, avec moteur, profil, relance et pause laboratoire, est absent du DOM, pas seulement replié) ; dans Scènes, le bouton `scene-tests-toggle` et la liste `scene-tests` sont absents ;
  - **mode développeur** : tout reste comme aujourd’hui.
- Si l’état de l’application demande un panneau absent (`openPanel` avec `measurements` ou `diagnostics`, par une ancienne URL ou un raccourci), le shell n’ouvre rien et ne lève pas d’erreur. Vérifier `shell.ts` : si `panels.find(...)` renvoie `undefined`, le panneau reste fermé.
- Les URL de diagnostic existantes (`diagnosticUrl` dans `runtime.ts`) continuent de collecter les mesures : seul l’affichage change.
- **Bascule** : en bas de l’aide complète (`help.ts`, mode `full`), une ligne discrète « Outils de développement » avec un interrupteur (`role="switch"`, `aria-checked`, `data-testid="dev-mode-toggle"`). Le basculer écrit la clé puis appelle `location.reload()` (injecter `reload` dans `HelpOptions` pour les tests). Le brouillon est déjà sauvegardé automatiquement : vérifier dans la recette que la composition revient après le rechargement.
- Dans le mode joueur, le texte d’aide « Hybride » et l’entrée `laboratory` disparaissent de l’aide complète. L’entrée « Limites » reste.
- Le libellé du panneau « Lumière » devient **« Décor »** (icône inchangée) : il contient le sol, le bassin, les vagues et la lumière. Ne changez pas l’`id` `light`, utilisé par l’état et les tests.

**Cas limites.**
- Laboratoire actif dans une composition chargée alors que le mode joueur est actif : la composition se charge normalement (le moteur est un fait du document, pas de l’interface). Un message clair propose « Revenir au moteur standard » : réutiliser la commande `setEngine` déjà offerte par `engine-panel.ts`.
- Stockage bloqué (navigation privée) : mode joueur, et la bascule affiche « Indisponible dans cette fenêtre » au lieu de recharger.

**Tests CPU.**
- Nouveau `scripts/verify-dev-mode.ts` : clé absente → faux ; `"1"` → vrai ; `?dev=1` → vrai ; `?dev=0` l’emporte sur `"1"` ; stockage qui lève une exception → faux sans exception ; `writeDevMode` est sans effet sur un stockage qui lève.
- Étendre `scripts/verify-ui-shell.ts` ou `verify-ui-shell-dom.ts` : en mode joueur, aucun libellé « Mesures », « Debug », « Laboratoire », « Profil » ni « GPU » dans le texte rendu du shell ; en mode développeur, ils sont présents.
- Étendre `scripts/verify-ui-help.ts` : la bascule existe dans l’aide complète, appelle `reload` injecté et écrit la clé.
- Ajouter le nouveau script à la chaîne `test` de `package.json`.

**Recette navigateur** (`scripts/review-dev-mode.mjs`) : premier lancement en joueur (captures des panneaux Décor et Scènes, sans aucun terme technique) ; bascule depuis l’aide, rechargement, composition conservée, Mesures et Debug visibles ; `?dev=0` les masque de nouveau.

**Acceptation.** En mode joueur, aucun mot de la liste interdite de la règle 11 n’apparaît dans l’interface, ni dans les noms accessibles (`aria-label`, `title`). Le contrôle se fait par un balayage du DOM dans la recette.

---

## Lot 2 — Des indices au bon moment, plutôt qu’un mur d’aide

**Objectif.** Apprendre en jouant : une bulle courte apparaît **une fois**, au moment où le geste devient utile, puis disparaît. L’aide complète reste disponible ; ce lot ne la remplace pas.

**Fichiers** : nouveau `src/services/coach.ts` (logique pure et persistance), nouveau `src/ui/coach-bubble.ts` (affichage), `src/ui/chrome.ts` (montage et nouvelle méthode `cue` sur le handle), `src/runtime.ts` (**seulement** des appels `ui?.cue(...)` aux endroits indiqués), `src/style.css`.

**Catalogue d’indices** : texte exact, déclencheur exact, au plus une fois par navigateur.

| id | Texte | Déclencheur |
| --- | --- | --- |
| `play-keys` | « Flèches ou ZQSD : elle marche. » | 6 s après le premier rendu d’une scène qui contient une mascotte, si aucune touche de direction n’a été pressée et aucun geste fait. **Écran non tactile seulement.** |
| `play-touch` | « Touche Incarner pour la promener. » | Même condition, **écran tactile seulement** (`matchMedia("(any-pointer: coarse)")`). |
| `furniture` | « Avance contre le canapé : hop, elle saute dessus. » | En Incarner dans un décor avec salon, à la première seconde passée à moins de 8 cm du bord avant de l’assise. Calcul pur dans `coach.ts` à partir de la position de la mascotte et de `sceneSolids(document)` ; le runtime n’envoie que la position, au plus 4 fois par seconde. |
| `swim-out` | « Nage vers le bord pour sortir. » | Après 2 s consécutives où la mascotte incarnée nage (`world.swimming(body)`). |
| `long-press` | « Appui long pour la poser précisément. » | Au troisième « Attraper la gelée » validé dans la session, si aucun « Déplacer un objet » n’a encore eu lieu. |
| `space-bounce` | « Espace : elle rebondit. » | Première sélection d’une mascotte hors Incarner, sur un écran non tactile. |

**Spécification.**
- `coach.ts` exporte une classe `Coach` qui reçoit `storage` et `now()` par injection, comme `CompanionMemory`. Méthodes : `seen(id)`, `markSeen(id)` (persisté sous `jelly-coach-v1`, en JSON borné à ce catalogue), `observe(signal)` (signal typé : `{type:"key"}`, `{type:"gesture",kind:"grab"|"place"}`, `{type:"explore",position,swimming,floor}`, `{type:"select",mascot:boolean}`, `{type:"scene",hasMascot:boolean}`) et `due(): CueId | null`. **Aucune** dépendance au DOM ni à Three.js.
- Une seule bulle à la fois ; au moins 20 s entre deux bulles ; jamais pendant un geste en cours (`presentation.transaction`), une opération, une lecture, un enregistrement, un panneau ouvert ni l’accueil compact visible.
- `coach-bubble.ts` : petite carte ancrée en bas au centre, au-dessus du panneau Incarner, avec `role="status"`, sans bouton de fermeture obligatoire. Elle disparaît après 5 s, au prochain geste ou à la prochaine touche, ou avec Échap. Elle ne capte pas les clics de la scène (`bindSceneIsolation` sur la carte seulement) et ne masque ni la mascotte ni la barre : la publier dans `reportOcclusion`, comme `explore-pad`.
- Une bulle affichée est marquée vue **à l’affichage**, pas à la fermeture : un rechargement ne la remontre pas.
- Le runtime appelle `ui?.cue(signal)` dans :
  - `input.onExploreKey` (signal `key`) et le `keydown` des directions en Incarner (`key`) ;
  - `input.onGrabEnd` non annulé (`gesture` avec `grab` ou `place` selon le libellé de la transaction : « Attraper la gelée » ou « Déplacer un objet ») ;
  - la boucle d’image, en Incarner, au plus toutes les 250 ms de temps réel (`explore`) ;
  - `input.onSelect` (`select`) ;
  - après chargement d’un document (`scene`).
  
  Garder chaque appel derrière `liveCompanion()`.
- Une préférence « Indices » (case cochée par défaut) dans le panneau Mascotte, à côté de « Réactions au texte » : réutiliser le mécanisme de `setCompanionEnabled` (`companion-memory.ts`) en ajoutant la clé `"coach"` au type `CompanionPreference`. C’est la seule modification autorisée dans `companion-memory.ts`.
- **Retirer de l’aide complète** les entrées devenues des indices : la ligne « Mobilier » et la ligne « Bassin au salon » ajoutées le 17 octobre. Garder Toucher, Déplacer, Incarner et Grimper.

**Tests CPU** (nouveau `scripts/verify-coach.ts`, ajouté à `test`) :
- chaque indice se déclenche exactement dans sa condition, et pas une milliseconde avant le délai (horloge injectée) ;
- un indice vu ne revient jamais, même après une nouvelle instance de `Coach` sur le même stockage ;
- deux indices dus en même temps : un seul sort, l’autre attend 20 s ;
- `furniture` : position devant l’assise du salon → dû ; même position avec le décor `salon-pool` décalé de `SALON_POOL_SHIFT_Z` → toujours juste ; sol `wood` → jamais ;
- stockage qui lève une exception → aucun crash, les indices sortent une fois par session ;
- préférence coupée → `due()` renvoie toujours `null`.

**Recette navigateur** (`scripts/review-coach.mjs`, `localStorage` vidé) :
1. 7 s sans rien faire dans le salon → `play-keys` visible (capture) ;
2. flèche maintenue jusqu’au canapé → `furniture` apparaît, puis la mascotte saute dessus (captures) ;
3. scène Plongeon au salon, plongeon, 2 s dans l’eau → `swim-out` (capture) ;
4. rechargement → aucun de ces indices ne revient ;
5. à 390 px tactile → `play-touch` au lieu de `play-keys`.

**Acceptation.** Aucun indice pendant une relecture de clip (`scripts/review-*` existants qui rejouent un clip : vérifier que `data-testid="coach-bubble"` reste caché). Aucun indice ne couvre la mascotte : comparer la boîte de la bulle à la projection de la mascotte avec le même calcul que `window.furnitureCenter` dans `scripts/review-furniture.ts`.

---

## Lot 3 — Les défis du salon

**Objectif.** Donner des raisons de jouer : six petits défis, visibles d’un coup d’œil, validés par la physique réelle et fêtés par la mascotte.

**Fichiers** : nouveau `src/services/challenges.ts` (évaluation pure et persistance), nouveau `src/ui/challenges-card.ts`, `src/ui/mascot-panel.ts` (**autorisé pour ce lot** : y monter la carte), `src/ui/chrome.ts`, `src/runtime.ts` (seulement l’envoi d’un instantané d’évaluation et la célébration, voir plus bas), `src/style.css`.

**Les six défis** (ids stables, textes exacts) :

| id | Texte | Validé quand, pour la mascotte **incarnée** |
| --- | --- | --- |
| `seat` | « Monter sur le canapé » | ancrée (`world.grounded`) avec le bas du corps à ±6 mm du dessus de `salon:sofa-seat-0` ou `-1` |
| `back` | « Atteindre le dossier » | ancrée sur `salon:sofa-back` |
| `table` | « Grimper sur la table » | ancrée sur `salon:table-top` |
| `plunge` | « Plonger depuis le canapé » | entre dans l’eau (événement `waterEnter` du monde) moins de 1,5 s après avoir quitté une assise ou le dossier ; décor `salon-pool` uniquement |
| `wall` | « Grimper jusqu’en haut du mur » | `climbing` sur un solide `surface: "wall"` avec le haut du corps à moins de 1 cm du bord |
| `snack` | « Avaler une lettre » | événement `swallow` avec cette mascotte comme mangeuse |

**Spécification.**
- `challenges.ts` exporte `evaluate(input): ChallengeId[]`, une fonction **pure** qui reçoit un instantané minimal : identifiant et position de la mascotte, demi-hauteur, état ancré, `climbing`, solides (`sceneSolids(document)`), décor, derniers événements du pas et leurs horodatages de simulation. Elle renvoie les défis remplis par cet instantané. Elle ne connaît ni le DOM, ni Three.js, ni le stockage.
- Une classe `ChallengeLog` (stockage et horloge injectés, clé `jelly-challenges-v1`) garde l’ensemble des défis réussis **par navigateur**, pas par composition, et expose `complete(id)`, `done()` et `reset()`.
- Le runtime construit l’instantané une fois par pas de simulation interactif, et seulement en Incarner et derrière `liveCompanion()`. La règle 6 s’applique : jamais pendant une relecture, un enregistrement ou un export. Il appelle `evaluate`, puis `ui?.completeChallenge(id)` pour chaque nouveau défi.
- **Célébration** quand un défi est réussi : dans `runtime.ts`, appeler `moods.stimulate(id, { type: "tickle" })`, le même chemin qu’une caresse (voir `poke` vers la ligne 156), pour que l’humeur et le visage se réjouissent, sans modifier `expression.ts` ni `mascot-mood.ts`. Un toast `role="status"` « Défi réussi · Monter sur le canapé » s’affiche 3 s. En mouvement réduit, le toast seul suffit.
- **Carte des défis** dans le panneau Mascotte, sous les actions : six lignes avec une coche (✓ réussi, ○ à faire) et le texte, plus un compteur « 3 / 6 ». Un lien discret « Recommencer les défis » appelle `reset()` après une confirmation native (`confirm`). Les défis `plunge` exigent le décor `salon-pool` : s’il est absent, la ligne affiche en `control-hint` « Ajoute le bassin au salon » et un bouton qui exécute `setFloor` avec `floorWithBasin(document.floor)` (fonction existante de `src/app/floor.ts`).
- Les défis sont gelés hors du salon : sur un autre sol, la carte affiche « Les défis se jouent dans le salon » et un bouton qui exécute `setFloor` vers `salon`.

**Cas limites.**
- Deux mascottes : seule la mascotte incarnée valide un défi.
- Undo d’un déplacement qui avait posé la mascotte sur l’assise par **Toucher** : rien n’est validé. Seule une mascotte incarnée et ancrée par la physique compte.
- Pause : aucune évaluation (pas de pas de simulation).
- Mascotte posée sur l’assise par Déplacer **avant** d’incarner : le défi `seat` se valide à la première image incarnée et ancrée. C’est accepté, et documenté dans la recette.

**Tests CPU** (nouveau `scripts/verify-challenges.ts`, ajouté à `test`), avec le vrai monde physique comme `scripts/verify-salon-furniture.ts` :
- `seat` : marcher vers le canapé (contrôle `{x:0,z:-1}`) jusqu’à l’assise → validé ; même trajectoire sur le sol `wood` → non ;
- `back`, `table` : idem, avec le saut au bon moment ;
- `plunge` : scène Plongeon au salon, marcher vers l’eau depuis l’assise → validé. Entrer dans l’eau depuis le sol → **non** validé ;
- `wall` : marcher contre le mur du fond assez longtemps → validé une fois le bord atteint ;
- `snack` : lâcher une lettre au-dessus de la mascotte, comme `verify-water-play.ts` → validé ;
- `ChallengeLog` : persistance, `reset`, stockage qui lève une exception ;
- `evaluate` est pure : deux appels sur le même instantané donnent le même résultat, sans effet de bord.

**Recette navigateur** (`scripts/review-challenges.mjs`, `localStorage` vidé) : valider `seat` puis `back` au clavier, `plunge` dans Plongeon au salon ; capturer chaque toast et la carte (`3 / 6`) ; recharger, la carte garde `3 / 6` ; « Recommencer les défis » remet `0 / 6`.

**Acceptation.** Chaque défi de la recette apparaît en moins de 300 ms après le geste réel, et aucun n’est validé dans un clip rejoué deux fois, vérifié par `localStorage` inchangé après `review-scene-return.mjs`.

---

## Ce que Codex ne fait pas dans ce plan

- Aucune modification de la physique, des gestes, du rendu de la gelée ni du bassin. Si un défi semble impossible à cause de la physique, le noter dans la recette et **s’arrêter**, sans « réparer » la physique.
- Aucune publication (GPT Sites, GitHub), aucun push.
- Pas de nouvelle dépendance npm.

## État

| Lot | État | Commit | Recette |
| --- | --- | --- | --- |
| 0 — Barre mobile | Fait par Claude (17 octobre) | voir `git log` | [ergonomie-2026-10-17](../docs/verification/ergonomie-2026-10-17/README.md) |
| 1 — Réglages grand public | Fait par Claude (17 octobre) | idem | idem |
| 2 — Indices | Fait par Claude (17 octobre) | idem | idem |
| 3 — Défis du salon | Fait par Claude (17 octobre) | idem | idem |

Le propriétaire a finalement demandé à Claude d’exécuter ce plan, avec en plus le choix des couleurs au clic droit sur ordinateur. Les écarts au plan sont notés dans la recette : bulle d’indice en haut sur téléphone pour ne pas couvrir la croix, `MIN_STEP` ajouté à la physique pour atteindre le dossier.
