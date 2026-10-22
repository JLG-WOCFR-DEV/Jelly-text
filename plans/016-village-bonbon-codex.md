# 016 — Un petit Animal Crossing au pays du bonbon (plan pour Codex)

22 octobre 2026. Demande du propriétaire : faire de l'app « un petit Animal Crossing, mais dans le monde du bonbon ».

**Point de départ** :
- la Mini-ville aux proportions d'Animal Crossing, avec ses ponts, sa rivière rose, ses maisons où l'on grimpe, sa fontaine au nounours et ses lampadaires sucettes ;
- l'heure de la journée et la nuit cuite, avec les lucioles ;
- la mascotte qu'on incarne et ses humeurs, la mémoire des compagnons, les défis, les indices et le partage.

Il manque ce qui fait un Animal Crossing : **des habitants qui vivent, des choses à ramasser, des poches, des pépites, un atelier, un village qu'on aménage et un nouveau jour qui donne envie de revenir**.

## Vision : la boucle d'une visite de 10 minutes

1. On arrive le matin (heure réelle, si on l'a choisie). **Guimauve** nous salue sur la place : « Oh, te revoilà ! La barbe à papa a poussé cette nuit. »
2. On **ramasse** les cristaux de sucre et les berlingots tombés près de la rivière, on **secoue** un arbre à barbe à papa, et on **pêche** une guimauve dans l'eau rose.
3. Les **poches** se remplissent. À la pâtisserie, on **vend** le surplus contre des **pépites de sucre**.
4. **Réglisse**, un peu grognon, veut trois berlingots. On les lui **offre** : il nous donne une recette.
5. À l'**atelier** de la halle, on **fabrique** un banc en guimauve, puis on l'**installe** devant la fontaine en mode Aménager.
6. Le soir, les lampadaires s'allument. La nuit, on attrape des **lucioles** au filet, et la statue brille.
7. On ferme l'onglet. Le lendemain, **nouveau jour** : d'autres objets à ramasser, d'autres demandes, une lettre dans la boîte.

**Ton** : doux, drôle, jamais punitif. Rien ne se perd, rien n'est urgent. Tout est en français. Les habitants parlent en phrases courtes, avec une personnalité reconnaissable.

## Architecture (contrat pour tous les lots)

- **Un mode, pas une autre app.** Le « Village » est la composition de la Mini-ville, plus une couche de jeu **en direct seulement** : jamais pendant un enregistrement, une relecture ou un export, comme les défis et la mémoire des compagnons. Nouveau dossier `src/village/` : logique pure, testable sur CPU, sans DOM ni three.
- **Sauvegarde du village** : `src/village/store.ts`. Une clé `jelly-village-v1`, versionnée avec une migration, sur le modèle de `CompanionMemory`, avec **l'horloge et le stockage injectés** pour les tests. Elle contient :
  - jour courant, pépites, poches (20 cases), Bonbonthèque (collection, avec la date de première trouvaille) ;
  - amitié de chaque habitant, demandes du jour, recettes connues, courrier ;
  - préférence « heure réelle ».

  Elle ne contient **ni positions physiques ni objets de la scène**.
- **Ce qui vit dans la composition** : les habitants sont des mascottes de la scène (`SceneObject.villager?: VillagerId`, champ optionnel et validé dans `scene.ts`). Les objets installés sont des accessoires de la scène (`prop` existant pour la collision, plus `decorItem?: DecorItemId` pour l'apparence). Ainsi l'annulation, le brouillon et **le lien de partage emportent l'aménagement du village**.
- **Graine du jour** : `dayKey = AAAA-MM-JJ`, avec bascule à **5 h locale**. Tout ce qui est quotidien (objets à ramasser, demandes, stock de la boutique, courrier) dérive de `hash(dayKey + identifiant)`. Aucun `Math.random()` dans la logique. Les tests fixent l'horloge.
- **Heure réelle** : une préférence du navigateur. Quand elle est active, le rendu utilise l'heure locale (`daylight(heureLocale)`) **sans modifier** `light.hour` du document. Les exports gardent l'heure du document.
- **Les habitants bougent par `body.control`**, qui existe déjà pour chaque mascotte. Un port du runtime, `villageDriver`, fixe chaque pas la commande de marche des habitants non incarnés. Le cœur de la physique ne change pas.
- **Budget** : p95 ≤ 20 ms dans la ville avec le joueur et **3 habitants dehors en même temps**. Les autres sont « à la maison ».
- **Accessibilité** : tout se fait au clavier et au doigt, avec annonces vocales et mouvement réduit respecté.

## Règles pour Codex

1. **À lire d'abord** : `AGENTS.md`, `DESIGN.md`, ce plan, le README, et les plans 013 à 015 avec leurs recettes (`ville-heure-2026-10-18`, `finitions-*`).
2. **Lecture seule** : `src/physics/world.ts`, `src/physics/solids.ts`, `src/physics/solid-contact.ts`, `src/physics/mascot-control.ts`, `src/sdf/*` et `src/engines/*`. `PropKind` reste `block | ramp | post` : un objet décoratif choisit l'une de ces formes pour sa collision. Si un lot semble exiger une modification de ces fichiers, **s'arrêter** et le noter.
3. **Autorisés** : `src/app/types.ts` et `src/app/scene.ts` pour les champs `villager` et `decorItem` (validation, encodage, lien de partage), `src/app/controller.ts` pour les commandes nouvelles ou étendues, `src/runtime.ts` et `src/runtime/*` pour les ports, `src/ui/*`, `src/graphics/*` (sauf la lumière cuite existante, qu'il faut garder compatible), `src/services/*`, `scripts/*` et `assets/*`.
4. **Portly** pour toute commande, comme au plan 015. Blender en ligne de commande pour les modèles, depuis des scripts (`candy_kit.py` existe) : la source de vérité est le script, jamais une édition manuelle du `.blend`.
5. **Un lot, un commit**, en français, avec la ligne `Co-Authored-By: Codex <noreply@openai.com>`. **Pas de push.** `npm run check` vert à chaque commit. Une recette Chrome réelle par lot dans `docs/verification/village-<lot>-<date>/`, avec captures. `node scripts/run-recettes.mjs <base> --set tout` doit rester vert : ajouter un ensemble `village`. Ligne d'état mise à jour en bas de ce plan.
6. **Aucun test existant affaibli.** Un attendu qui change légitimement est mis à jour, avec la raison dans le commit.
7. **Textes** : français naturel et court, sans anglicisme. Les noms des habitants et des objets suivent le tableau ci-dessous.

## Lot V0 — Fondations du mode Village

- `src/village/clock.ts` : `dayKey(date)` avec bascule à 5 h, et `hash(seed)` déterministe (FNV-1a ou équivalent).
- `src/village/store.ts` : schéma, validation, migration depuis rien, sauvegarde après chaque changement (avec un léger délai), et tolérance au stockage bloqué, comme dans `ChallengeLog`.
- `createVillageDocument()` dans `src/app/scene.ts` : la ville, le joueur (le fantôme), les **six habitants** à leur maison (positions sèches devant leur porte, en unités de plan × `TOWN_SCALE`) et le mot **JELLY** sur la place. La démo d'accueil devient ce village. `?decor=` garde son comportement pour les autres décors.
- **Heure réelle** : une case « Heure réelle » dans le panneau Décor. Cochée, le rendu suit l'horloge locale à la minute près, sans écrire dans le document. Elle est cochée par défaut au premier lancement du village.
- **Bandeau discret** du village, en haut à gauche sous le nom de la composition : jour (« Mardi 22 octobre »), heure si l'heure réelle est active, pépites. Il est masqué hors du village.
- **Tests** : `scripts/verify-village-store.ts` (migration, bascule à 5 h, stockage bloqué, déterminisme de la graine) et `verify-daylight` étendu (heure réelle sans écriture dans le document).
- **Acceptation** : un premier lancement crée le village, recharger garde les pépites et le jour, et changer la date simulée fait passer au jour suivant. Recette Chrome avec horloge simulée (`page.clock` de Playwright).

## Lot V1 — Action, ramassage, poches et Bonbonthèque

- **Touche Action** :
  - au clavier : **E**, ou Entrée pendant Incarner ; Espace reste le saut ;
  - au doigt : un bouton **« Action »** sur la croix tactile (`explore-pad.ts`), qui affiche le verbe du moment (Ramasser, Parler, Secouer, Pêcher, Vendre, Fabriquer, Installer) ;
  - au-dessus de l'objet visé, une petite étiquette indique ce que fera l'action.
- **Objets à ramasser** : 12 à 16 par jour, placés d'après la graine du jour sur la terre ferme, jamais dans l'eau ni dans un solide (réutiliser la recherche de place de `floor-seating.ts`). Sorte selon le lieu :
  - cristaux de sucre sur les rues ;
  - berlingots sur les berges ;
  - dragées sous les arbres ;
  - une plume de réglisse rare.

  Rendu en `InstancedMesh` par sorte, avec un léger rebond (figé en mouvement réduit). Rayon de ramassage de 6 cm autour de la mascotte incarnée.
- **Poches** : 20 cases, empilement de 10 par sorte. Panneau « Poches » ouvert par la touche **I** ou un bouton du bandeau. Grille de portraits, nom, quantité. On peut jeter (l'objet retombe au sol) ou offrir (lot V3). Quand les poches sont pleines, une annonce douce : « Tes poches sont pleines. »
- **Bonbonthèque** : collection de toutes les sortes trouvées, avec la date de première trouvaille et une phrase de description par sorte. Elle sert aussi de progression : « 9 / 30 trouvés ».
- **Sons** : ramasser, poches pleines (`jelly-sound.ts`). **Annonces vocales** : « Cristal de sucre ramassé (3). »
- **Tests** : `verify-village-items.ts` (placement sec et déterministe, empilement, poches pleines, collection).
- **Acceptation** : une recette au clavier ramasse 5 objets, ouvre les poches, jette un objet et le ramasse de nouveau. Le lendemain simulé, les objets sont nouveaux.

## Lot V2 — Habitants qui vivent

| Id | Nom | Forme (`mascotShape`) et parfum (`flavor`) | Personnalité | Maison |
| --- | --- | --- | --- | --- |
| `guimauve` | Guimauve | `mochi`, `strawberry` | douce, accueillante | house-2 |
| `reglisse` | Réglisse | `bunny`, `cassis` | grognon au cœur tendre | house-1 |
| `praline` | Praline | `cloud`, `yuzu` | sportive, toujours en mouvement | house-5 |
| `berlingot` | Berlingot | `drop`, `lemon` | snob et théâtral | house-6 |
| `caramel` | Caramel | `star`, `cola` | paresseux, gourmand | house-7 |
| `dragee` | Dragée | `ghost`, `lime` | joyeuse, curieuse | house-8 |

Dragée partage la forme du joueur, mais pas sa couleur : le joueur reste le fantôme `blueberry`.

- **Grille de marche** : `src/village/navgrid.ts`, une grille de 4 cm calculée depuis `sceneSolids` et `sceneWaters` de la ville. Elle marque le sec, l'eau, les solides plus hauts qu'un saut, et les ponts franchissables. A* en 8 directions, chemin lissé, mis en cache par décor.
- **Emploi du temps** par personnalité, en créneaux de l'heure de jeu : réveil vers 7 h à 9 h, place, boutiques, ponts, berges, sieste de Caramel, retour à la maison le soir, sommeil la nuit (sauf Praline, qui court jusqu'à 22 h).
- **Présence** : au plus **3 habitants dehors** en même temps ; les autres sont « à la maison », c'est-à-dire cachés et non simulés. Les choix suivent l'emploi du temps et la graine du jour. Un habitant rentre et sort par sa porte, avec une courte animation d'échelle et de fondu.
- **Pilote** : `src/runtime/village-driver.ts` fixe la commande de marche des habitants dehors, avec une vitesse de promenade et des pauses. Si un habitant est bloqué plus de 2 s, il recalcule son chemin ; au bout de trois échecs, il est replacé au point sûr le plus proche. Rien ne tourne pendant un enregistrement, une relecture ou un export, ni quand l'habitant est incarné, greffé ou saisi.
- **Humeurs** : l'humeur existante réagit (contentement en marchant, joie quand on lui parle). Salut de la mémoire des compagnons au premier passage du jour (« hello » ou « yawn »).
- **Tests** : `verify-village-nav.ts` (aucun chemin dans l'eau, les ponts relient les rives, toute porte est atteignable depuis la place), `verify-village-schedule.ts` (déterminisme, 3 dehors au plus, tout le monde à la maison à 2 h), et une simulation CPU de 60 s avec la vraie physique, sans habitant dans l'eau ni coincé.
- **Acceptation** : recette Chrome de 3 minutes à 10 h, puis à 23 h. Les habitants se promènent, rentrent le soir, et le p95 reste ≤ 20 ms avec 3 habitants et le joueur. Les mesures sont consignées.

## Lot V3 — Parler, offrir, se lier

- **Bulle de dialogue** au-dessus de l'habitant, dans le style de verre lisible de l'app, avec le nom de l'habitant. Choix « Discuter », « Offrir… », « Au revoir », au clavier (flèches, Entrée, Échap) et au doigt. Annonce vocale du texte. Pendant le dialogue, l'habitant s'arrête et se tourne vers le joueur.
- **Répliques** : `src/village/lines.ts`, des modèles par personnalité × contexte. Contextes :
  - heure (matin, soir, nuit) ;
  - objet récemment trouvé ;
  - demande en cours ;
  - niveau d'amitié ;
  - événement du jour ;
  - le joueur est une chimère ;
  - le joueur est dans l'eau.

  Au moins 25 répliques par personnalité, sans répétition dans la journée tant qu'il en reste.
- **Amitié** : de 0 à 5 cœurs. Elle monte en parlant (une fois par jour), en offrant (plus pour un objet aimé) et en terminant une demande. À 3 cœurs, l'habitant offre une recette ; à 5, une photo encadrée à installer.
- **Demandes du jour** : 1 ou 2 habitants demandent un objet, une quantité ou une petite action (« Viens me voir sur le pont ce soir »). Récompense en pépites, recette ou objet. Tout est suivi dans la sauvegarde.
- **Courrier** : une boîte aux lettres devant la halle, sous forme d'objet et de solide. Une lettre par jour au plus : remerciement, invitation, recette. Panneau de lecture.
- **Tests** : `verify-village-dialogue.ts` (choix des répliques, absence de répétition, amitié, demandes et récompenses, déterminisme).
- **Acceptation** : recette « parler à Guimauve, accepter la demande de Réglisse, ramasser, offrir, recevoir la récompense, lire la lettre du lendemain ».

## Lot V4 — Pépites, vente et boutique

- **Vendre** à la pâtisserie : l'action près de la vitrine ouvre le comptoir. Prix par sorte, avec un bonus de 20 % sur « l'objet du jour ». Confirmation pour vendre une pile entière.
- **Boutique** à la boulangerie : 4 objets décoratifs et 1 recette par jour, d'après la graine. Achat en pépites, avec confirmation si le total dépasse 500.
- **Bandeau** : les pépites s'animent au changement, figées en mouvement réduit.
- **Équilibre** : un tableau des prix dans `src/village/economy.ts`. Une visite de 10 minutes doit permettre d'acheter un petit objet ; un objet rare demande plusieurs jours. Le vérifier par une simulation CPU de 7 jours de jeu « moyen ».
- **Tests** : `verify-village-economy.ts`.
- **Acceptation** : recette « vendre 10 objets, acheter un banc ». Le compte des pépites survit au rechargement.

## Lot V5 — Atelier, objets et mode Aménager

- **Catalogue décoratif** : 16 objets au moins, chacun avec sa forme de collision parmi `block | ramp | post`. Banc en guimauve, lampadaire sucette, clôture en réglisse, fleur bonbon, parasol en gaufrette, panneau en chocolat, pot de dragées, arche en berlingot, fontaine en chocolat, petit pont en biscuit, tabouret macaron, cabane en pain d'épices, statue de nounours, guirlande, tapis de barbe à papa, photo encadrée d'habitant.
- **Modèles** : `scripts/build-village-items.py`, avec les fonctions de `candy_kit.py` et la palette de la ville. Il exporte `src/assets/village-items.glb` (Draco, ≤ 700 Ko), plus des aperçus pour la Bonbonthèque et la boutique. Chargé à la demande au premier objet installé.
- **Atelier** à la halle : l'action ouvre la liste des recettes connues, avec ingrédients requis, possédés et manquants. « Fabriquer » consomme les ingrédients et donne l'objet dans les poches. Il y a des recettes de départ, et d'autres viennent par les habitants, la boutique et le courrier.
- **Mode Aménager** : depuis un objet décoratif dans les poches, « Installer » montre un fantôme de l'objet sur une grille de 5 cm (en plan), au clavier et au doigt. R pour tourner par quart de tour, Entrée pour poser, Échap pour annuler.
  - **Validation** : sur la terre ferme, sans recouvrir un solide, une porte (couloir de 7 cm), un pont, la fontaine ni un autre objet, et à l'intérieur du socle de la ville.
  - L'objet devient un accessoire de la scène : `prop` pour la collision, `decorItem` pour l'apparence. La pose est **une étape d'annulation**.
  - « Ranger » rend l'objet aux poches.
- Les objets installés apparaissent pour quiconque ouvre le **lien de partage**, même sans sauvegarde du village.
- **Tests** : `verify-village-crafting.ts` (recettes, ingrédients, poches pleines), `verify-village-placement.ts` (validation de pose, collisions réelles via `sceneSolids`, porte jamais bloquée), et le décodage du lien avec des objets installés.
- **Acceptation** : recette « fabriquer un banc, l'installer devant la fontaine, s'y asseoir en sautant dessus, annuler, refaire, partager le lien, l'ouvrir dans un nouveau contexte ».

## Lot V6 — Activités : secouer, pêcher, chasser les lucioles

- **Secouer** un arbre à barbe à papa : l'action contre le tronc fait trembler la couronne (animation du nœud de l'arbre, sans physique) et tomber 1 à 3 boules de barbe à papa à ramasser, une fois par arbre et par jour.
- **Pêche aux guimauves** : sur une berge face à l'eau, avec la canne fabriquée ou offerte par Praline.
  1. L'action lance le bouchon.
  2. Après un délai aléatoire selon la graine, une ombre de guimauve approche.
  3. Au « plouf », il faut appuyer dans une fenêtre de 0,5 s (élargie à 1 s avec l'option d'accessibilité « Moins de réflexes »).
  4. La prise est une guimauve, un caramel mou, une sucette perdue, ou une botte en réglisse rare.

  Le bouchon flotte sur le courant, dans le sens du bief. Le geste est entièrement au clavier ou au doigt, et les sons sont adoucis.
- **Lucioles** la nuit : elles sont déjà affichées. Avec le filet, l'action près d'une luciole l'attrape (elle va dans les poches et la Bonbonthèque). La luciole capturée disparaît de l'essaim ; elles reviennent le lendemain soir.
- **Outils** : canne, filet et petite pelle. La pelle déterre un « trésor » marqué d'un petit éclat au sol, une fois par jour. Les outils sont des objets des poches ; l'action choisit l'outil adapté au contexte.
- **Tests** : `verify-village-activities.ts` (fenêtres de temps, déterminisme des prises, une secousse par jour, lucioles de nuit seulement).
- **Acceptation** : recette « secouer un arbre, pêcher deux fois (une réussite, un raté), attraper une luciole à 23 h, déterrer un trésor ».

## Lot V7 — Vie du village

- **Événements du jour**, d'après la graine et le jour de la semaine :
  - **marché du dimanche** : la boutique propose 2 objets de plus et un étal apparaît sur la place ;
  - **fête des lucioles** : un soir sur sept, lucioles doublées et habitants sur la place jusqu'à minuit ;
  - **concours de pêche** : un samedi sur deux, organisé par Praline.

  Les événements sont annoncés par les habitants et le courrier.
- **Temps** facultatif et doux : une **pluie de vermicelles** un jour sur dix environ. Particules légères, désactivées en mouvement réduit et en Éco. Les habitants ouvrent un parapluie en gaufrette. La pluie n'empêche aucune activité.
- **Ambiance sonore** : boucle douce par moment de la journée, jouée seulement après une interaction (règle des navigateurs), avec un réglage de volume et coupée par défaut si `prefers-reduced-motion`. Garder la bibliothèque de sons existante, sans fichier lourd : synthèse ou boucles de moins de 100 Ko.
- **Tests** : déterminisme des événements, et aucun effet en Éco ni en mouvement réduit.
- **Acceptation** : captures du marché, de la fête des lucioles et de la pluie. p95 ≤ 20 ms pendant la fête.

## Lot V8 — Téléphone, accessibilité, performance

- **Téléphone**, à 390 × 844 et 320 × 640 :
  - bouton Action large ;
  - poches, dialogue, atelier et Aménager en feuilles du bas ;
  - cibles d'au moins 44 px, sans débordement ;
  - `review-ergonomie` étendu au village.
- **Clavier** : tout le jeu jouable sans souris, avec l'aide (**?**) qui liste les touches du village. **Lecteur d'écran** : annonces pour ramassage, dialogues, ventes et pose.
- **Qualité Éco** : 2 habitants dehors au plus, moins de lucioles, pas de pluie.
- **Performance** : mesurer le p95 et la médiane avec le joueur et 3 habitants, de jour et de nuit, en Auto et en Éco. Les consigner. Budget ≤ 20 ms en Auto sur le Mac de référence.
- **Acceptation** : recettes téléphone et clavier vertes, mesures consignées.

## Lot V9 — Bilan et démo

- `run-recettes --set village` et `--set tout`, puis `npm run check`.
- README : une section « Jouer au village » (boucle, touches, sauvegarde, heure réelle, partage d'un village aménagé). L'aide est mise à jour.
- Recette de bilan `docs/verification/village-bilan-<date>/README.md`, avec une capture par lot et une courte vidéo WebM d'une visite (avec l'enregistrement existant, habitants à l'arrêt pendant l'enregistrement, comme prévu).
- Ligne d'état ci-dessous à jour, et liste des limites.

## Ce que Codex ne fait pas

- Toucher au cœur de la physique (règle 2). Si les habitants demandent une interaction physique nouvelle, comme se pousser, s'asseoir sur un banc ou porter un objet, la décrire dans la recette : c'est un travail pour Claude.
- Passer au-delà de **3 habitants dehors**. Le coût des contacts par mascotte est le travail de Claude (voir le correctif de l'à-coup, commit `015029b`, sur une branche à fusionner avant le lot V2).
- Pousser ou publier.

## État

| Lot | État | Commit | Recette |
| --- | --- | --- | --- |
| V0 — Fondations | Livré : sauvegarde, horloge et accueil, Chrome et CPU verts | 5a77274 | [V0](../docs/verification/village-V0-2026-10-22/README.md) |
| V1 — Action, ramassage, poches | Tranche livrée, marche continue validée en V8. Bloqué : portraits des ressources à compléter | 65986f0 | [V1](../docs/verification/village-V1-2026-10-22/README.md) |
| V2 — Habitants | Tranche livrée : navigation et CPU verts. Qualification à 3 habitants levée par Claude (`dc6125c`, masque de corps par brique : 18,3 ms en Auto). Reste : entrées et sorties animées | 0a9ab92 | [V2](../docs/verification/village-V2-2026-10-22/README.md) |
| V3 — Parler, offrir, se lier | Tranche livrée, contextes raccordés en V7. Bloqué : approche physique de la boîte à qualifier | 099b3d0 | [V3](../docs/verification/village-V3-2026-10-22/README.md) |
| V4 — Pépites et boutique | Livré, CPU et Chrome verts, solde conservé au rechargement | fbafd2d | [V4](../docs/verification/village-V4-2026-10-22/README.md) |
| V5 — Atelier et Aménager | Livré : seize modèles, atelier, pose devant la fontaine, saut, historique et partage ; portraits complétés en V8 | b082c18 | [V5](../docs/verification/village-V5-2026-10-22/README.md) |
| V6 — Activités | Livré : cinq activités Chrome et CPU verts ; boules persistantes depuis V8 | 3b978f4 | [V6](../docs/verification/village-V6-2026-10-22/README.md) |
| V7 — Vie du village | Livré : CPU vert et captures Chrome ; le budget de fête est tenu depuis `dc6125c` (`review-village-events` vert) | d8dc313 | [V7](../docs/verification/village-V7-2026-10-22/README.md) |
| V8 — Téléphone, accessibilité, performance | Livré : téléphone, clavier et CPU verts. Depuis `dc6125c`, trois habitants dehors, p95 de 18,2 à 18,4 ms en Auto, Équilibrée et Éco, de jour comme de nuit | f511379 | [V8](../docs/verification/village-V8-2026-10-22/README.md) |
| V9 — Bilan et démo | Bilan, vidéo décodée et contrôle final vert. `run-recettes --set tout` à **21/21** après `dc6125c` (Claude, 22 octobre) | ce commit | [Bilan](../docs/verification/village-bilan-2026-10-22/README.md) |
