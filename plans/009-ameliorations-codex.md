# 009 — Plan d’amélioration confié à Codex

16 octobre 2026 · Suite de la [feuille de route 008](008-roadmap-mascotte-eau.md). R1, R2, R3, R5 et R6 sont faits ; R0 et R4 attendent le propriétaire ; R8 demande un téléphone réel. Le lancer libre est corrigé ([recette](../docs/verification/lancer-2026-10-16/README.md)). Travail confié à Codex (GPT-6 Astra, effort xhigh ; repli : GPT-6.1 Sol).

## Point de départ

| Élément | État au 16 octobre | Ce qui manque |
| --- | --- | --- |
| Escalade et course | **Non commité** : `src/physics/mascot-control.ts`, `src/physics/scene-solids.ts`, `scripts/verify-mascot-control.ts` et des retouches dans `runtime.ts`, `world.ts`, `explore.ts`, `explore-pad.ts`, `help.ts`, `recording.ts`. `verify-mascot-control` (27), `verify-explore` (55), `verify-ui-explore-pad` (24) et `tsc` sont verts | Recette navigateur, relecture d’un clip, `npm run check`, page de recette, commit |
| Lumière au sol (R7) | `SalonContactShadows` et `CausticField` ignorent la respiration et l’humeur | Tout le lot |
| Bulle qui s’échappe | Limite notée dans la [recette « Jouer dans l’eau »](../docs/verification/jouer-eau-2026-10-15.md) | Rendu d’une bulle hors du corps |
| `src/runtime.ts` | 932 lignes très denses ; contrôle, relecture, diagnostics et rendu mêlés | Modules testables, sans changement de comportement |
| Mobile (R8) | Aucune mesure sur appareil | Un banc de mesure prêt à l’emploi pour le propriétaire |

## Règles à respecter

Demande complémentaire du propriétaire pendant l’exécution : publier une version stable sur GPT Sites pour la montrer, puis reprendre ce plan. [Démo et qualification de publication](../docs/verification/sites-2026-10-16.md). Cette autorisation remplace l’interdiction de publication pour cette démo ; aucun push sur GitHub ni GitHub Action.

1. Lire d’abord : `AGENTS.md`, `DESIGN.md`, `ROADMAP.md`, ce plan, le plan 008 et les recettes citées.
2. **Préserver le travail non commité.** Ne jamais lancer `git checkout`, `git stash`, `git reset` ni reformater les fichiers modifiés. Le lot 0 qualifie l’escalade existante ; il ne la réécrit pas.
3. **Un lot à la fois, dans l’ordre.** Un commit par lot, avec un message en français dans le style du dépôt. Pas de push, pas de publication, **aucune GitHub Action** ni service payant.
4. **Déterminisme.** Tout ce qui bouge suit `PHYS.step` et l’horloge de simulation. La pause fige ; la relecture, l’export et undo/redo reproduisent le même état. Jamais d’heure murale hors de la session interactive (règle de R5).
5. **Compatibilité.** Les compositions existantes se rechargent sans changement. Tout nouveau champ est optionnel et validé dans `src/app/scene.ts`. Le laboratoire refuse ce qu’il ne sait pas faire.
6. **Mouvement réduit** respecté à chaque lot : lumière fixe, pas de pulsation, pas de secousse.
7. **Commandes via Portly** (cf. `AGENTS.md`) : `job_id="$(portly temp '<commande>' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"` puis `portly wait "$job_id"`. Réutiliser le serveur géré `Jelly Text/dev` (port 5273) au lieu d’en démarrer un. Si le bac à sable bloque Portly, lancer seulement des commandes bornées (`node --experimental-strip-types scripts/…`, `npx tsc --noEmit`), jamais un serveur.
8. **Fin de lot** : `npm run check` vert, recette navigateur avec captures, page dans `docs/verification/`, statut mis à jour ici. Distinguer **implémenté**, **vérifié dans le navigateur** et **testé sur CPU**. Une suite verte ne suffit pas : le rendu en mouvement reste le critère principal.
9. **Fichiers du lot mascotte** (`src/graphics/expression.ts`, `mascot.ts`, `mascot-mood.ts`, `eaten-letters.ts`, `src/ui/mascot-panel.ts`) : lecture seule, sauf mention explicite dans un lot.

## Lots

### Lot 0 — Qualifier et livrer l’escalade et la course · priorité bloquante

Le code est écrit et ses tests CPU passent. Il reste à prouver qu’il tient en conditions réelles.

**Vérifier dans le navigateur**, dans le salon puis dans « Passage étroit » :
- **Maj** double la vitesse au clavier ; le pavé tactile propose la même course ;
- avancer contre un mur du salon, un bloc ou un poteau fait grimper ; relâcher laisse collé ; reculer ou Espace fait lâcher avec une petite poussée vers l’extérieur ;
- arrivée au sommet d’un bloc : la mascotte passe le rebord et s’y pose, sans tremblement ni traversée ;
- pas d’escalade sur une rampe, dans l’eau, ou si l’adhérence du matériau est ≤ 0,05 ; l’aide l’explique ;
- la fenêtre encastrée et les murs du salon bloquent la marche, mais n’existent pas sur les autres sols.

**Cas limites à couvrir par des tests** s’ils ne le sont pas déjà :
- Échap, perte de focus ou changement d’onglet pendant l’escalade : `releaseMascotControl` remet `climbing` à `null` et la gravité reprend ;
- pause pendant l’escalade : rien ne bouge, la reprise est propre ;
- un ancien instantané sans `control`, `climbing` ni `climbCooldown` se restaure ;
- relecture d’un clip de 10 s avec course, escalade et saut mural, deux fois de suite : positions identiques à 1e-6 près. Les anciens clips sans `running` se relisent comme avant ;
- 30, 60 et 120 Hz donnent la même trajectoire d’escalade ;
- `contactShadows` suit désormais `props.solids(...)` : l’ombre des murs ne doit pas apparaître sous les gelées.

**Livrable.** `docs/verification/escalade-2026-10-16/README.md` avec captures (montée, rebord, saut mural, passage étroit), puis un commit qui inclut les fichiers non suivis.

### Lot 1 — Sa lumière au sol (R7 du plan 008)

Points d’entrée : `src/graphics/contact-shadows.ts` (`SalonContactShadows.update`), `src/graphics/caustics.ts` (`CausticField`), `src/graphics/mascot-breath.ts` (`breathWeight`, `breathCurve`), `moodLook` dans `src/graphics/mascot-mood.ts` (lecture seule).

- **Respiration.** Sous chaque mascotte, l’ombre de contact et la caustique pulsent avec sa propre respiration : même phase, amplitude discrète, environ ±8 % de rayon et d’intensité.
- **Humeur.** Elles se teintent selon l’humeur : plus chaude quand elle est joyeuse, plus pâle quand elle est fatiguée. Passer cette teinte en paramètre ; ne pas modifier `mascot-mood.ts`.
- **Dans l’eau.** Sa caustique se mêle à celles du bassin, sans double comptage ni tache plus claire que l’eau.
- **Tous les sols** : salon, céramique, bois, travertin et bassin. Si un sol n’a pas d’ombre de contact aujourd’hui, le documenter plutôt que de l’ajouter en douce.
- **Coût.** Aucune passe supplémentaire : uniformes ou attributs d’instance seulement.

**Acceptation** :
- captures à 0 s, 1,7 s et 3,4 s sur la même vue : pulsation visible mais discrète ;
- mouvement réduit et pause : lumière fixe ;
- huit mascottes en Tempête : p95 de l’image ≤ 20 ms sur le desktop de référence, comme au plan 007 ;
- test CPU : la teinte et l’amplitude dépendent seulement de l’horloge de simulation et de l’humeur ; deux relectures donnent les mêmes valeurs.

### Lot 2 — Une bulle s’échappe quand elle plonge

Limite ouverte de R3. Quand une mascotte entre vite dans l’eau ou passe sous la surface, une à trois petites bulles quittent son corps, montent et éclatent à la surface en laissant une petite impulsion dans `water-field`.

- Rendu instancié, avec un plafond de 12 bulles libres dans la scène et un recyclage. Réutiliser le matériau des bulles internes (`src/graphics/bubbles.ts`) plutôt qu’un nouveau shader.
- Les bulles libres font partie de l’instantané du monde, ou se dérivent de façon déterministe d’un événement enregistré. Choisir et justifier.
- Désactivées en mouvement réduit et en qualité Éco.

**Acceptation** :
- capture d’une plongée dans « Bain de lettres » où une bulle monte puis éclate ;
- relecture identique deux fois ;
- ajout et retrait répétés du bassin (×50) : aucune fuite de ressources (`verify-gpu-lifecycle`).

### Lot 3 — Alléger `src/runtime.ts`, sans changer le comportement

Le runtime porte le contrôle de la mascotte, la relecture, les diagnostics du canevas (`dataset.*`) et le rendu dans une seule fonction de près de mille lignes. Chaque lot récent l’a fait grossir.

- Extraire, dans cet ordre, trois modules à frontières nettes : la **session Explorer** (entrée, `body.control`, sortie, relecture de la marche) ; les **diagnostics du canevas** (écriture des `dataset`) ; la **relecture** (`replayGrab`, `replayWalk`, saut en attente).
- Un commit par extraction. Aucun changement de nom public, de format de fichier, de commande ni de valeur de `dataset` : les scripts `review-*` et `verify-*` doivent passer sans retouche.
- Chaque module extrait reçoit un test CPU direct s’il n’en a pas.

**Acceptation** :
- `npm run check` vert après chaque commit ;
- `scripts/review-waves.mjs`, `review-bath.mjs` et la recette du lot 0 rejoués : mêmes valeurs ;
- `runtime.ts` réduit d’au moins 25 %, sans module fourre-tout.

### Lot 4 — Préparer la qualification mobile (R8)

Codex n’a pas de téléphone. Il prépare tout pour que le propriétaire n’ait plus qu’à mesurer.

- Une page de mesure accessible depuis **Réglages → Mesures** : scénario fixe (1, 4 puis 8 personnages, bassin en Houle, 60 s chacun), affichage de la médiane et du p95 de l’image, de la qualité effective et de l’adaptateur WebGPU, puis export d’un JSON local. Rien n’est envoyé hors du navigateur.
- Vérifier que `npm run preview:https` sert la version compilée sur le réseau local et documenter la marche à suivre pour l’ouvrir sur un iPhone ou un Android (certificat auto-signé compris).
- Simulation DPR 2 à 390 × 844 dans le navigateur pour vérifier la page de mesure et ses contrôles, sans en tirer de conclusion de performance.

**Acceptation** :
- test CPU du scénario : durées, ordre et format du JSON ;
- `docs/verification/mobile-banc-2026-10-16.md` : mode d’emploi en français, tableau vide à remplir, critère 30 images/s et règle de baisse de la qualité Éco.

## Hors périmètre

Demandes ajoutées pendant l’exécution par le propriétaire :

- Corriger le retour apparent au début sur GPT Sites : **FAIT**, [cause, régression et publication de la version 2](../docs/verification/retour-scene-2026-10-16/README.md).
- Pouvoir sauter et se poser sur le mobilier du salon : **FAIT**, [recette et supports](../docs/verification/mobilier-controle-2026-10-16/README.md).
- Afficher un bouton « Incarner » lorsqu’une mascotte est sélectionnée : **FAIT**, [recette sur ordinateur et écran étroit](../docs/verification/mobilier-controle-2026-10-16/README.md).

- **R0 et R4** (sons) : ils attendent les retours d’écoute du propriétaire.
- Mesures mobiles réelles, publication, hébergement, GitHub Actions.
- Accessoires, comptes, données distantes, MP4, multijoueur, débordement de l’eau.

## Statut

| Lot | État |
| --- | --- |
| 0 — Escalade et course | FAIT — [recette](../docs/verification/escalade-2026-10-16/README.md), contrôles complets verts, double relecture sans écart |
| 1 — Lumière au sol | FAIT — [recette](../docs/verification/lumiere-sol-2026-10-16/README.md), p95 18,6 ms avec huit mascottes en Tempête |
| 2 — Bulle qui s’échappe | FAIT — [recette](../docs/verification/bulles-libres-2026-10-16/README.md), double relecture identique, ressources stables sur 50 cycles |
| 3 — Alléger le runtime | FAIT — [trois extractions et recette](../docs/verification/runtime-2026-10-16/README.md), 696 lignes (−25,3 %), limite du sélecteur historique du bain documentée |
| 4 — Banc mobile | FAIT — [banc et guide HTTPS](../docs/verification/mobile-banc-2026-10-16.md), trois mesures réelles de 60 s sur viewport simulé, export et restauration validés ; mesures sur téléphone à faire par le propriétaire |
