# 015 — Bilan de l'app et finitions confiées à Codex

18 octobre 2026, après le commit `8513e19` (mini-ville agrandie, démo dans la ville, bouton Décor, heure de la journée).

## Bilan

### Ce que l'app sait faire

- **Matière** : lettres et formes en gelée transmissive, sur des moteurs hybride et volumétrique, avec bulles, inclusions et fusion. Les couleurs se changent au clic droit.
- **Mascotte** : neuf formes et des expressions. **Incarner** au clavier, sur la croix tactile ou avec un joystick analogique. Elle saute sur les meubles, escalade, nage et surfe. Les chimères conservent leurs visages, celles de deux mascottes comprises.
- **Décors** :
  - salon, avec un bassin et une machine à vagues ;
  - Rivière rose ;
  - **Mini-ville** aux proportions d'Animal Crossing, avec sa lumière cuite façon GI (lightmap Cycles et sondes pour les gelées), sa statue du fantôme en SSS et la nuit qui l'allume.
- **Heure de la journée** dans tous les décors.
- **Progression** : dix défis au salon et trois dans la ville, avec indices et célébration.
- **Partage** : vidéo WebM, PNG, feuille de partage native et lien de composition `#scene=`.
- **Accessibilité** : annonces vocales, couleurs au clavier, mouvement réduit, verre allégé en Éco.
- **Qualité** :
  - plus de 60 suites CPU dans `npm test`, dont 385 assertions pour la ville, 1 742 pour les défis et 122 pour l'heure ;
  - une vingtaine de recettes Chrome réelles ;
  - p95 d'environ 18 ms avec 4 mascottes dans la ville, sur le Mac de référence.

### Ce qui manque pour finir (constaté le 18 octobre)

| # | Constat | Mesure |
| --- | --- | --- |
| 1 | Les choix du panneau **Décor** ne se parcourent pas aux flèches : Tab passe d'un lieu à l'autre, la flèche ne bouge pas. Aucun test d'interface pour ce panneau. | Recette clavier : focus `decor-town`, puis `ArrowDown` reste sur `decor-town` |
| 2 | L'aide ne parle ni du **Décor** ni de l'**heure**. Aucun indice ne fait découvrir la nuit. | `src/ui/help.ts` |
| 3 | **Changer de décor garde les positions** des objets. En revenant dans la ville, une lettre peut tomber dans la rivière ou dans un mur. | Accueil dans la ville, puis Rivière rose, puis ville |
| 4 | **Poids de la première visite**, qui s'ouvre maintenant sur la ville. | `dist` : 7,3 Mo d'actifs, `index.js` de 1,55 Mo (457 Ko gzip), `town.glb` de 1,4 Mo, lightmap de 0,95 Mo. Les décodeurs Draco sont **en double** dans `dist/assets`, en plus de `dist/draco/` (environ 1,2 Mo). Les textures du parquet et du travertin sont émises même quand on ne visite pas le salon. |
| 5 | La lumière cuite ne connaît que l'après-midi. **La nuit, les lampadaires, les vitrines et la statue n'éclairent pas vraiment les murs** : seuls un halo au sol et une lumière ponctuelle les simulent. | Captures `ville-heure-2026-10-18/03`, `06` et `07` |
| 6 | **Téléphone** : la vue est mesurée à 390 × 844 sur le Mac (p95 de 17,5 ms, prête en 5,7 s en dev), jamais sur un vrai téléphone. Le panneau Décor n'a pas de mise en page mobile vérifiée. Le coût de la lumière ponctuelle et des halos n'a pas été mesuré en Éco. | `review-mobile-measurements` lancé seulement en salon |
| 7 | Plusieurs recettes écrivent par défaut dans `docs/verification/<ancienne date>` et **écrasent des captures historiques** quand on oublie l'argument de sortie. Aucun lanceur unique ne rejoue l'ensemble. | `review-ville.mjs`, `review-play-first.mjs`, etc. |
| 8 | La Rivière rose n'a ni lumière cuite ni nuit propre. | `candy-land.ts` |

### Réservé à Claude (non confié)

- Une partie greffée qui se pose sur le dessus des meubles : solveur de supports.
- Toute modification de `src/physics/world.ts`, `solids.ts`, `mascot-control.ts`, `src/sdf/*` et `src/engines/*`.

### Réservé au propriétaire

- La mesure sur un vrai téléphone.
- La republication de la démo.

---

## Règles pour Codex

1. **À lire d'abord** : `AGENTS.md`, `DESIGN.md`, ce plan, le README, et les recettes `ville-heure-2026-10-18`, `lumiere-cuite-2026-10-18` et `015-bilan`.
2. **Lecture seule** : `src/physics/world.ts`, `src/physics/solids.ts`, `src/physics/mascot-control.ts`, `src/sdf/*` et `src/engines/*`. Si un lot semble l'exiger, **s'arrêter** et le noter dans la recette et le tableau d'état.
3. **Portly** pour toute commande : `portly temp '…' --path <worktree> --timeout 30m`, puis `portly wait`. Jamais de serveur lancé autrement.
4. **Recettes** : Chrome installé, `headless: false`, captures. Les recettes du salon s'ouvrent avec `?decor=salon`, et celles de la ville passent par `scripts/town-review-kit.mjs`, en unités de plan.
5. **Un lot, un commit** : message en français, style du dépôt, terminé par `Co-Authored-By: Codex <noreply@openai.com>`. **Pas de push.** `npm run check` doit être vert à chaque commit. Chaque lot a un README de recette dans `docs/verification/finitions-<lot>-2026-10-18/`, et sa ligne d'état en bas de ce plan est mise à jour.
6. **Aucun test existant ne doit être affaibli.** Un test dont l'attendu change légitimement, par exemple la liste d'un menu, est mis à jour avec la raison dans le message de commit.

---

## Lot F0 — Lanceur de recettes et hygiène des sorties

- `scripts/run-recettes.mjs` rejoue une liste nommée de recettes contre une base donnée, chacune dans `/tmp/jelly-recettes/<date>/<recette>/`. Il écrit un `results.json` avec le code, la durée et la dernière erreur, et renvoie un code non nul si une recette échoue. Une option `--retry-failed` relance une fois les échecs.
- Ensembles :
  - `--set salon` : ergonomie, jouer d'abord, salon et bassin, chimère, duo, vidéo et chimère ;
  - `--set ville` : ville, défis de la ville, Rivière rose ;
  - `--set tout`.
- **Aucune recette n'écrit dans `docs/verification` par défaut** : la sortie par défaut devient `/tmp/...`. Une recette ne publie dans `docs/` que si on lui passe explicitement le dossier.
- **Acceptation** : `node scripts/run-recettes.mjs http://127.0.0.1:<port>/ --set tout` est vert. `git status docs/` reste vide après le lancement.

## Lot F1 — Panneau Décor accessible et testé

- Les lieux et les moments deviennent de vrais groupes radio, en tabindex mobile :
  - Tab entre dans le groupe sur l'élément coché ;
  - les flèches parcourent les choix, Début et Fin vont au premier et au dernier, Espace ou Entrée choisit ;
  - suivre le modèle du groupe de préréglages de `light-panel.ts`.
- Une annonce vocale par le service d'annonces existant au changement d'heure, après le geste : par exemple « 19 h, le soleil se couche », ou « 23 h, la nuit est tombée : la statue brille ». Une annonce au changement de lieu.
- Le focus revient sur le bouton Décor à la fermeture (Échap, clic dehors, choix).
- Nouveau `scripts/verify-ui-decor.ts`, dans le style de `verify-ui-toolbar.ts`. Il couvre :
  - rendu et état coché ;
  - navigation aux flèches ;
  - bassins désactivés hors moteur hybride ;
  - le curseur produit une seule transaction par geste ;
  - les annonces.
- **Acceptation** : le test passe. La recette Chrome au clavier ouvre Décor, choisit la Rivière rose aux flèches, règle 21 h au curseur, ferme, et le focus revient sur le bouton.

## Lot F2 — Aide, indice et découverte de la nuit

- `src/ui/help.ts` reçoit :
  - une entrée « Décor et heure » : lieux, moments, réglage fin, et le fait que l'heure est enregistrée ;
  - une ligne dans l'aide compacte si elle tient.
- Indice du coach (`src/services/coach.ts`, même style que les indices existants), une seule fois, après 40 s dans la ville de jour : « Essaie la nuit : Décor → Nuit. La statue s'allume. » Il est masqué en relecture et pendant une transaction, comme les autres.
- Un **défi de ville** facultatif, « Admirer la statue la nuit » : la mascotte incarnée reste au moins 3 s sur la place (rayon `plaza`), avec `light.hour` entre 21 h et 5 h, en direct seulement. Il apparaît dans la section Mini-ville de la carte des défis. `verify-challenges` reçoit un positif, un négatif de jour et un négatif en relecture. Mettre à jour le compte des défis et les tests qui le fixent.
- **Acceptation** : tests CPU verts. Recette Chrome avec l'aide ouverte, l'indice affiché, la nuit choisie depuis l'indice et le toast du défi.

## Lot F3 — Changer de décor sans perdre les objets

- Nouvelle fonction pure `seatObjectsForFloor(document, floor)` dans `src/app/` : par exemple `src/app/floor-seating.ts`. Elle lit `sceneSolids` et `sceneWaters` pour le nouveau décor. Pour chaque objet dont la position (x, z) tombe dans l'eau, dans l'emprise d'un solide plus haut qu'un saut, ou hors du décor :
  - elle cherche le point sec et libre le plus proche, sur une spirale de pas de 2 cm ;
  - elle repose l'objet juste au-dessus du support trouvé ;
  - elle garde l'ordre et l'écart relatif des lettres d'un même mot quand c'est possible.
- Elle est appelée par `setFloor` dans `src/app/controller.ts`, dans la même étape d'annulation. Un objet greffé (`graftedTo`) suit son hôte.
- **Cas particulier** : la composition d'accueil intacte, c'est-à-dire non modifiée depuis le chargement (`createWelcomeDocument`), reprend la disposition d'accueil du décor choisi. Ajouter les dispositions de la Rivière rose et du salon au même endroit que celle de la ville.
- Tests CPU dans un nouveau `scripts/verify-floor-seating.ts` :
  - aller-retour ville → Rivière rose → ville : aucun objet dans l'eau ni dans un mur ;
  - l'annulation restaure les positions d'origine ;
  - une greffe reste attachée.
- **Acceptation** : tests CPU verts. Recette Chrome sur trois allers-retours de décor, où JELLY reste lisible sur la terre ferme.

## Lot F4 — Première visite légère

- Mesurer avec `vite preview` (Portly) le poids réellement téléchargé par une première visite dans la ville, au bureau et en vue téléphone. Le consigner dans la recette.
- **Supprimer les décodeurs Draco en double** de `dist/assets`. Trouver quel import les émet. Seuls ceux de `dist/draco/` restent, servis hors ligne.
- Ne charger les textures du parquet, du travertin et de la céramique, ainsi que `salon.glb` et `candy.glb`, que lorsque leur décor est affiché, comme `town.glb` aujourd'hui.
- Découper le bundle : les panneaux et services lourds non nécessaires à la première image (laboratoire et moteur volumétrique, export vidéo et image, bibliothèque, comparaison) passent en `import()` dynamique. Aucun changement de comportement.
- `verify-dist.mjs` reçoit des budgets :
  - `index-*.js` ≤ 1,0 Mo non compressé ;
  - plus aucun `draco_*` dans `assets/` ;
  - textures du salon absentes du chemin critique, vérifié par la liste des requêtes de la recette.
- **Acceptation** : budgets tenus. Toutes les recettes vertes. Le poids de la première visite dans la ville baisse d'au moins 25 % par rapport à la mesure initiale du lot.

## Lot F5 — Lumière cuite de nuit dans la ville

- Étendre `scripts/bake-town.py` avec une option `--night`. Elle cuit une seconde lightmap avec les sources de la nuit :
  - ciel de lune bleu sombre ;
  - globes des lampadaires (émetteurs chauds, positions de `TOWN.lamps`) ;
  - vitrines (le matériau « Shop window » en émetteur chaud) ;
  - statue du fantôme : une sphère émissive rose à la position et à l'échelle de la statue, uniquement pour la cuisson.

  Sortie : `src/assets/town-lightmap-night.webp` (≤ 1 Mo, même dépliage UV). Le dépliage doit être **identique** à celui de la cuisson de jour : faire les deux cuissons dans le même passage, avec `--with-night`, pour garder un seul export du GLB.
- `src/graphics/town-land.ts` charge la carte de nuit à la demande, la première fois que `night > 0`. Il passe d'une carte à l'autre selon `night` : au-dessus de 0,5, la carte de nuit avec un gain qui monte, en dessous, la carte de jour. Pas de shader maison si ce n'est pas nécessaire. Le halo au sol et la lumière ponctuelle de la statue sont réduits pour ne pas compter la lumière deux fois.
- `verify-town-bake.mjs` vérifie la seconde carte : taille, budget, et la luminance moyenne près des lampadaires supérieure à celle des zones éloignées.
- **Acceptation** : captures de nuit avant et après (vue d'ensemble, place, rue d'un lampadaire). La lumière des lampadaires et de la statue se voit sur les murs voisins. p95 inchangé à ±1 ms.

## Lot F6 — Téléphone et qualité Éco

- Panneau Décor à 390 × 844 et à 320 × 640 : feuille fixée en bas, cibles ≥ 44 px, curseur utilisable au doigt, et aucun débordement. `review-ergonomie` doit tenir ces largeurs.
- En qualité **Éco** : pas de lumière ponctuelle de la statue (seulement son émissif) et pas de halos au sol des lampadaires. Le mesurer.
- Lancer `review-mobile-measurements` aussi dans la ville, de jour et de nuit, et consigner les p95.
- **Acceptation** : captures téléphone de la ville, de jour, de nuit et avec le panneau Décor ouvert. Mesures Éco et Auto consignées. Aucune régression des recettes.

## Lot F7 — Rivière rose au même niveau (facultatif, si le temps le permet)

- Généraliser la cuisson : `bake-town.py` devient `bake-decor.py --decor town|candy`, ou une fonction partagée. Cuire la lumière de la Rivière rose avec le même gain et le même chargement à la demande dans `candy-land.ts`.
- La nuit, les poteaux en sucre d'orge du diorama portent de petits globes lumineux, sur le modèle des lampadaires de la ville.
- **Acceptation** : captures de jour et de nuit, `verify-candy` vert, recette de la Rivière rose verte.

## Lot F8 — Bilan final

- Rejouer `run-recettes --set tout` et `npm run check`.
- Mettre à jour le README (démarrage, Décor, heure, défis), le tableau d'état ci-dessous, et une recette `docs/verification/finitions-bilan-2026-10-18/README.md` qui liste chaque lot, son commit, ses mesures et ses limites.

## État

| Lot | État | Commit | Recette |
| --- | --- | --- | --- |
| F0 — Lanceur de recettes | Livré : 9 recettes vertes, sorties temporaires | `4c47c11` | [F0](../docs/verification/finitions-F0-2026-10-18/README.md) |
| F1 — Décor accessible | Livré : 25 assertions et recette clavier vertes | `d0f5986` | [F1](../docs/verification/finitions-F1-2026-10-18/README.md) |
| F2 — Aide, indice, défi de nuit | Livré : aide, indice réel à 40 s, défi et parcours de jour verts | `28be16d` | [F2](../docs/verification/finitions-F2-2026-10-18/README.md) |
| F3 — Objets au changement de décor | Livré : 176 assertions, trois tours Chrome, JELLY au sec | `416826d` | [F3](../docs/verification/finitions-F3-2026-10-18/README.md) |
| F4 — Première visite légère | Livré : −37,79 %, entrée 587 Ko, décodeurs uniques, recettes vertes | `feda57a` | [F4](../docs/verification/finitions-F4-2026-10-18/README.md) |
| F5 — Lumière cuite de nuit | Livré : 662 Ko, luminance ×3,59, p95 stable à 0,1 ms | `3181e2b` | [F5](../docs/verification/finitions-F5-2026-10-18/README.md) |
| F6 — Téléphone et Éco | Livré : feuille tactile 44 px, 4 bancs de 60 s/effectif, Éco sans effets coûteux ; limite à 8 personnages | `408d2a3` | [F6](../docs/verification/finitions-F6-2026-10-18/README.md) |
| F7 — Rivière rose (facultatif) | Livré : cuisson commune, deux atlas, quatre globes ; recettes jour/nuit et rivière vertes | `23f54db` | [F7](../docs/verification/finitions-F7-2026-10-18/README.md) |
| F8 — Bilan final | Livré : check, neuf recettes et compléments verts ; première visite −37,76 %, p95 ville 18,4 ms | ce commit | [Bilan F0–F8](../docs/verification/finitions-bilan-2026-10-18/README.md) |
