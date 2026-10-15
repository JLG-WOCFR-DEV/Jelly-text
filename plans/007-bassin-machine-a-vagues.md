# 007 — Bassin avec machine à vagues

14 octobre 2026 · Statut : **FAIT ET INTÉGRÉ** le 15 octobre ([recette d’intégration](../docs/verification/integration-vagues-2026-10-15.md)) ; réserve de performance levée. Voir la [recette et les preuves](../docs/verification/machine-vagues-2026-10-14.md). Travail confié à Codex (GPT-6 Astra, effort xhigh). Feuille de route d’ensemble : [008](008-roadmap-mascotte-eau.md).

## Objectif

Le bassin d’eau ([recette du 14 octobre](../docs/verification/basin-2026-10-14/README.md)) reçoit une **machine à vagues** : un petit appareil visible au bout du bassin, avec une pale qui plonge dans l’eau et pousse des trains de vagues. Les vagues avancent, rebondissent sur les parois, se croisent et soulèvent les gelées, qui dérivent, tanguent et surfent. Les mascottes réagissent : elles sont joyeuses sur une belle vague et prennent peur quand une crête les frappe. L’eau répond aussi aux objets, avec des sillages et des remous quand on traîne une gelée.

La matière reste le produit : l’eau est un décor vivant, la mascotte reste au premier plan.

## Constat de départ (code au commit de ce plan)

| Élément | Aujourd’hui | Limite |
| --- | --- | --- |
| Surface | `waterSample` : trois sinus analytiques fixes ([water.ts](../src/physics/water.ts)) | Aucune propagation, aucun rebond, aucune source pilotable |
| Sillages | `WaterRipples` : au plus 12 anneaux décoratifs ([water-ripples.ts](../src/graphics/water-ripples.ts)) | La revue conclut `Partial — visible water response`, disposition `fix` : la propagation n’est pas lisible |
| Flottaison | `applyBuoyancy`, volumes SDF des six formes, traînée, parois ([water.ts](../src/physics/water.ts)) | Bonne base : à conserver |
| Rendu | Grille polaire 160 × 64 animée sur le CPU, réflexion planaire, caustiques procédurales ([basin.ts](../src/graphics/basin.ts)) | Bonne base : à alimenter par la nouvelle simulation |

## Règles à respecter

1. Lire d’abord : `AGENTS.md`, `DESIGN.md`, ce plan, la recette du bassin, `src/physics/world.ts`, `src/physics/water.ts`, `src/graphics/basin.ts`, `src/graphics/water-ripples.ts` et `scripts/verify-basin.ts`.
2. **Un lot à la fois, dans l’ordre**, avec un commit par lot (message en français, dans le style du dépôt). Pas de push.
3. **Déterminisme** : toute l’évolution de l’eau suit le pas physique fixe (`PHYS.step`) et l’horloge de simulation, jamais l’heure murale. La pause fige l’eau. La relecture d’un clip, l’export et undo/redo reproduisent le même état. L’état de l’eau fait partie de l’instantané du monde.
4. **Compatibilité** : les compositions existantes, avec ou sans bassin, se rechargent sans changement. Les nouveaux champs du document sont optionnels et validés dans `src/app/scene.ts`. Le moteur laboratoire refuse la machine, comme il refuse déjà le bassin.
5. **Mouvement réduit** : la machine reste utilisable mais plafonnée à « Douce », sans secousse de caméra. Le contrôle l’explique.
6. **Pas de nouvel asset externe** : la machine est modelée en code, avec les couleurs du design (ivoire, céramique, vert sauge `#33452c` en accent).
7. **Fichiers à ne pas modifier**, qui appartiennent au lot mascotte : `src/graphics/expression.ts`, `src/graphics/mascot.ts`, `src/graphics/mascot-mood.ts`, `src/graphics/eaten-letters.ts`, `src/graphics/mascot-breath.ts`, `src/ui/mascot-panel.ts`. Les réactions de la mascotte passent par les événements du monde et par les API existantes : `MoodTracker.stimulate`, `JellyVoice`, `jellyCue`. Dans `src/jelly-sound.ts`, on peut seulement **ajouter** un type de son.
8. **Commandes** : le serveur de dev et `npm run check` passent par Portly (cf. `AGENTS.md`). Si ton bac à sable empêche Portly, lance les commandes bornées directement (`node --experimental-strip-types scripts/…`, `npx tsc --noEmit -p .`, `npx vite build`), sans jamais démarrer de serveur toi-même. Un aperçu géré par Portly t’est fourni sur `http://127.0.0.1:5278/` s’il est indiqué dans ta consigne.
9. Distinguer clairement, dans les rapports, ce qui est **implémenté**, **vérifié dans le navigateur** ou seulement **testé sur CPU**.

## Lots

### Lot 0 — Point de départ mesuré

- Script de recette `scripts/review-waves.mjs`, sur le modèle de `scripts/review-mood.mjs` et `scripts/review-eat.mjs` : il charge « Au fil de l’eau », fait des captures face et trois-quarts, puis traîne une gelée dans l’eau.
- Mesurer le coût actuel de `Basin.update` et de la flottaison, avec 3 puis 8 corps.

**Acceptation** : les captures et les mesures de départ figurent dans `docs/verification/machine-vagues-2026-10-14/`.

### Lot 1 — Une vraie surface d’eau simulée

Créer `src/physics/water-field.ts` : un champ de hauteur sur une grille régulière couvrant l’ellipse du bassin.

- **Équation** : équation d’onde amortie en eau peu profonde.
- **Bord** : un masque elliptique, où la paroi réfléchit avec un coefficient réglable (environ 0,85).
- **Amortissement** : un léger amortissement global, pour que l’énergie reste bornée.
- **Résolution** : environ 96 × 70 en qualité haute, 64 × 46 en Éco.
- **Pas** : celui de `PHYS.step`.
- **Vitesse** : régler la vitesse des vagues pour la lisibilité à cette échelle miniature, pas pour le réalisme physique. Une vague doit traverser le bassin en 2 à 3 s.
- **Stabilité** : respecter la condition CFL, et le vérifier par un test.

API attendue :
- `sample(x, z)` → `{ height, dx, dz, vy }`, interpolé ;
- `addImpulse(x, z, radius, amount)` ;
- `snapshot()` / `restore()` ;
- `energy()`.

Intégration :
- Le monde possède le champ quand le bassin est actif. `world.step` l’avance, et `waterSample` interroge le champ. Une très faible houle ambiante remplace les trois sinus fixes, pour que le repos ne soit jamais mort.
- **Couplage gelées → eau** : un corps dont le volume immergé change, ou qui glisse dans l’eau, injecte une impulsion proportionnelle. C’est ce qui produit les sillages et les éclaboussures, et cela remplace `WaterRipples`. Supprimer ce code devenu mort.
- **Couplage eau → gelées** : la poussée d’Archimède se calcule sur la hauteur locale. Une force horizontale suit la pente et la vitesse de l’eau ; les gelées dérivent avec les vagues.

**Acceptation (tests CPU)** :
- une impulsion au centre forme un anneau qui atteint la paroi, revient et s’amortit ;
- l’énergie décroît après l’arrêt de toute source ;
- dix minutes simulées restent finies ;
- 30, 60 et 120 Hz donnent le même état ;
- un instantané restauré redonne exactement la même évolution ;
- traîner un corps laisse un sillage mesurable derrière lui, ce qui clôt la réserve de la revue ;
- les six formes flottent toujours, comme aujourd’hui (`verify-basin`).

### Lot 2 — La machine (document, commande, physique)

**Document.** Ajouter `SceneDocument.waveMachine?: { mode: "off" | "gentle" | "swell" | "storm" }`, affiché « Arrêt », « Douce », « Houle », « Tempête ». Il est optionnel, absent équivaut à « off », et il est validé.

**Commande.** Ajouter `setWaveMachine` :
- entrée d’annulation « Machine à vagues » ;
- ajoutée aux listes de commandes du runtime, du mock et des commandes enregistrées pour la relecture ;
- refusée en laboratoire et sans bassin.

**Physique.**
- **Pale** : une source oscillante sur le bord −X de l’ellipse (une bande de cellules forcées).
- **Démarrage et arrêt** : montée progressive en 1,5 s, arrêt en 2 s. Le début de l’oscillation est enregistré dans le monde, pour que la phase soit déterministe.
- **Réglages par mode** :

| Mode | Période | Hauteur de crête |
| --- | --- | --- |
| Douce | 1,8 s | ≈ 2 mm |
| Houle | 1,4 s | ≈ 4 mm |
| Tempête | 1,0 s | ≈ 7 mm, plafonnée sous le bord (marge de 19 mm) |

  Pas de débordement simulé.
- **Gelées** : elles montent et descendent avec la vague et dérivent dans le sens de propagation. Les parois les retiennent toujours ; seul un soulèvement au-dessus du bord les fait sortir, comme aujourd’hui.
- **Événements du monde** :
  - `waveLift` : une gelée soulevée par une crête ;
  - `waveHit` : une crête qui frappe fort.

  Ils sont émis par corps, avec une intensité.

**Acceptation (tests CPU)** :
- passer d’« Arrêt » à « Houle », annuler, rétablir et relire donnent les mêmes positions, à 1e-6 près ;
- une gelée posée à l’opposé de la pale dérive vers la paroi d’en face sans la traverser ;
- en Tempête, la crête reste sous le bord ;
- en mouvement réduit, le mode effectif est plafonné à « Douce » ;
- un ancien fichier sans `waveMachine` se recharge identique.

### Lot 3 — Rendu de l’eau et de la machine

**Eau.** La surface lit le champ :
- hauteurs et normales par sommet. Rééchantillonner la grille polaire existante, ou passer à une grille cartésienne masquée, au choix si c’est justifié ;
- les crêtes concentrent la lumière : liseré clair, jamais d’écume opaque ;
- les caustiques sur la mosaïque suivent les vraies pentes ;
- la réflexion se déforme avec les normales réelles.

Qualité adaptative : moins de sommets et une réflexion réduite en Éco.

**Machine.**
- **Forme** : petit caisson en céramique ivoire posé sur le rebord −X, avec une pale qui oscille réellement en phase avec la source physique.
- **Voyant** : discret, en vert sauge quand elle tourne.
- **Ombres** : elle porte ses ombres et n’entre pas en collision avec les gelées. Elle est hors de l’eau ; la pale agit par la source.

**Toucher la machine** : un tap sur le caisson fait passer au mode suivant (Arrêt → Douce → Houle → Tempête → Arrêt). C’est la même commande que dans le panneau, donc annulable.

**Acceptation** :
- dans le navigateur, une crête se voit traverser le bassin et revenir après la paroi, en face et en trois-quarts, sur desktop et mobile ;
- le sillage derrière une gelée traînée est lisible sur les captures ;
- la pale bouge en phase avec les vagues ;
- les gelées et le visage restent lisibles à travers l’eau.

### Lot 4 — Commandes et accessibilité

- **Panneau.** Dans Réglages → Lumière → Sol et décor, quand « Bassin d’eau » est choisi, ajouter un groupe « Machine à vagues » : un contrôle segmenté Arrêt / Douce / Houle / Tempête, avec noms accessibles en français et état sélectionné annoncé. Il est désactivé, avec une explication, en laboratoire. En mouvement réduit, il indique « limitée à Douce ».
- **Ajouter.** Optionnel : une entrée « Machine à vagues » qui installe le bassin s’il manque, puis met la machine sur « Douce ».
- **Aide.** Une ligne dans l’aide.
- **Raccourci clavier.** Aucun.
- **Tests UI** : `verify-ui-light` et un test dédié vérifient l’état, l’annulation, le refus en laboratoire et le plafond en mouvement réduit.

### Lot 5 — Jouer avec les vagues

- **Scène.** Une démonstration « Grosses vagues » : bassin, machine en Houle, trois mascottes de formes différentes et une lettre qui flotte.
- **Réactions, par les API existantes uniquement** :
  - `waveLift` → `moods.stimulate(id, { type: "launch" })` : joie et énergie ;
  - `waveHit` fort → `{ type: "impact", speed }` : frayeur et tremblement.

  Le visage suit déjà ces humeurs et ces vitesses.
- **Son**, si l’interrupteur « Sons de gelée » est actif :
  - ajouter un type de son « vague » dans `jelly-sound.ts` : glissement grave et doux, une fois par crête qui touche une gelée, avec limitation de cadence ;
  - « éclaboussure » à l’entrée dans l’eau.
- **Avaler.** Une lettre qui flotte et touche le haut d’une mascotte est avalée par le mécanisme existant (`trySwallow`), sans code spécifique. Le vérifier.

### Lot 6 — Qualification et livraison

- `npm run check` vert (via Portly, ou commandes bornées, voir la règle 8).
- Mesures avant/après sur la même machine (reprendre le lot 0) :
  - champ d’eau ≤ 0,4 ms CPU médian par image en qualité haute ;
  - mise à jour du maillage ≤ 0,6 ms ;
  - p95 de l’image avec 8 corps en Tempête ≤ 20 ms sur le desktop de référence.

  Le mobile n’est pas annoncé sans appareil réel.
- Tenue dans le temps : 10 minutes de Tempête sans dérive d’énergie ni fuite de ressources (ajout et retrait répétés du bassin).
- Relecture d’un clip de 10 s avec vagues, deux fois de suite : positions identiques.
- Recette `docs/verification/machine-vagues-2026-10-14.md` en français : fait, vérifié dans le navigateur, limites, captures.
- Mettre à jour le README (rubrique Utilisation) et le statut de ce plan.

## Hors périmètre

Débordement de l’eau, éclaboussures en particules, nage pilotée en Explorer, vagues en laboratoire volumétrique, vidéo MP4.
