# C3, la règle — l'outil en main : note de relecture

Auteur : Opus (Claude), branche `opus/020-c3` (empilée sur `opus/020-b2`, `dc66f7f`), 14 novembre 2026. Relecteur attendu : Codex, qui fait ensuite la roue d'outils et l'invite d'action.

## Ce que fait le lot

Avant, tous les outils des poches agissaient à la fois : la touche d'action choisissait le geste le plus proche, canne, filet et pelle confondus. Désormais **un seul outil est en main**, et la touche fait ce que cet outil permet.

- Canne en main au bord de l'eau : on pêche.
- Filet en main au même endroit : on ne pêche pas. La touche propose « Prendre · canne à guimauves » ; un second appui lance la ligne.
- Mains vides : on secoue les arbres, et la touche propose l'outil que le lieu demande, s'il est dans les poches.

La gelée porte l'outil à son flanc droit et le manie quand il sert : lancer de la canne, coup de filet, coup de pelle, arrosoir penché. Le corps s'écrase un peu sous l'effort.

## Comment

### La règle : `packages/sim/tools.ts`

- **État sauvegardé.** Le module `tools` passe en **version 2** avec `held` : l'outil en main, ou `null`. Une sauvegarde en version 1 garde son usure et s'ouvre mains vides. Un build plus ancien qui lit une version 2 se protège, comme pour tout module plus récent.
- `holdTool(s, outil | null)` : ne prend qu'un outil présent dans les poches. `heldTool(s)` : l'outil en main, ou `null` s'il a quitté les poches. `ownedTools(s)` : ce qu'une roue propose.
- **La main lâche ce qui quitte les poches** (`settleTools`, appliqué à chaque validation) : outil cassé, posé, offert ou vendu. Si un second exemplaire reste, la main le prend.
- **`chooseDeed`** décide du geste, en trois passes sur les gestes possibles ici :
  1. ce que fait l'outil en main ;
  2. ce que font les mains nues (secouer un arbre) ;
  3. prendre l'outil que le lieu demande, s'il est dans les poches.

  Chaque geste n'est cherché qu'une fois, et seulement si une passe en a besoin.

### Le branchement : `src/runtime/village-session.ts`

`activityTarget` ne teste plus `countItem` geste par geste : il décrit neuf gestes (filet ; arbre de la ville ; arbre fruitier ; trésor, arrosage, déterrage, fossile, rocher ; pêche), chacun avec son outil, et laisse `chooseDeed` trancher. L'ordre de la liste garde les priorités d'avant (un insecte posé sur un tronc est attrapé avant que l'arbre soit secoué, filet en main).

- Ranger la canne pendant que la ligne est à l'eau relâche la ligne.
- Un geste fait avec un outil déclenche son mouvement (`swing`) ; prendre un outil n'en déclenche pas.
- Pour la roue de Codex, la session expose `tools()` (`{held, owned}`) et `holdTool(outil | null)`.
- Pour les recettes, en attendant la roue : `dataset.holdTool` prend un outil (vide : range), `dataset.swingTool` joue le geste. Lecture : `dataset.heldTool`, `dataset.toolGesture` (`outil:compteur`), `dataset.toolPose`.

### L'outil porté : `src/graphics/held-tool.ts` (nouveau)

Quatre petits modèles (canne, filet, pelle, arrosoir), créés à la première prise. `toolSwing(outil, âge)` donne la pose : des poses clés par outil, de 0,5 à 0,9 s, qui partent du repos et y reviennent. Sous « Mouvement réduit », l'outil reste au repos et le corps ne s'écrase pas ; le geste est quand même compté.

## Ce que les preuves établissent

### Test CPU : `scripts/verify-tools.ts`, 125 assertions (82 avant)

- Main : vide au départ ; seul un outil des poches se prend ; se range ; survit à un rechargement ; version 1 migrée (usure gardée, mains vides) ; main invalide refusée ; lâche l'outil posé ou vendu ; prend le second filet quand le premier casse ; vide quand le dernier casse.
- Choix du geste : canne en main sur un poisson, on pêche, et rien d'autre n'est même cherché ; chaque outil fait son geste ; mains vides, on secoue ; **filet en main sur un poisson sans insecte, la touche propose la canne** ; les mains nues passent avant un changement d'outil ; un outil absent des poches n'est jamais proposé ; une main restée sur un outil disparu compte comme vide ; chaque geste est cherché une fois au plus.
- Gestes : un par outil, du repos au repos, amplitude lisible (0,7 à 1,6 rad), sans à-coup, aucun sous mouvement réduit, aucun pour ce qui n'est pas un outil.

### Recettes

| Recette | Ce qu'elle établit |
| --- | --- |
| `village-activities` | Sauvegarde ouverte **filet en main** : devant une ombre, pas d'invite « Pêcher », mais « Prendre · canne à guimauves » ; après l'appui, canne en main, sans geste ; le lancer compte un geste de canne ; devant un insecte le filet est repris et son geste compté ; fossile et trésor avec la pelle |
| `village-orchard`, `village-garden`, `village-tools` | Arroser, déterrer et frapper passent par l'outil en main, pris sur place |
| `village-frost`, `village-herbarium` | Leur étape de pêche prend la canne d'abord |
| `village-hand` (nouvelle, page du jeu) | Mains vides au départ ; chaque outil porté au repos, puis loin du repos à mi-geste, puis revenu ; l'outil en main survit à un rechargement (module en version 2) ; rangé, rien n'est porté ; sous mouvement réduit le geste est compté et l'outil ne bouge pas |

Images regardées sur la page du jeu : la gelée avec chacun des quatre outils, le filet et l'arrosoir à mi-geste.

### Suite complète

Le 14 novembre, machine très chargée (charge moyenne 54 au départ, GPU à 94 % à la fin) :

- `npm run check` : vert (121 tests CPU, build, `verify-dist`).
- `--set tout` : **33 recettes sur 37 au premier passage**. Les quatre échecs, un par un :

| Recette | Cause | Suite donnée |
| --- | --- | --- |
| `village-herbarium`, `village-frost` | **Régression de ce lot.** Le salon de thé cédait la touche d'action à la pêche (`verb === "Pêcher"`) ; avec la canne dans les poches et non en main, l'action devenait « Prendre » et le salon reprenait la touche. | Corrigé : « prendre la canne là où un poisson attend » compte comme pêcher (`leads`). Les deux recettes repassent seules. |
| `game-camera` | Marche au clavier sous charge : le joueur n'était pas arrivé sur la plage au moment du relevé. | Passe seule. Fragilité déjà notée depuis A6. |
| `village-tabs` | La page reste sur « Préparation de la surface GPU… » ou « Compilation du matériau… » pendant 90 s. | **Sans rapport avec ce lot** : échoue de même sur le commit de B2 (2 sur 2), et l'ancienne recette sur l'ancien code, servi par le serveur de Codex, échoue de même (2 sur 2), alors qu'elle passait l'après-midi. Voir plus bas. |

Après la correction : `npm run check` vert, et `village-activities`, `-orchard`, `-garden`, `-tools`, `-hand`, `-dialogue`, `-herbarium`, `-frost`, `game` et `game-camera` passent seules. **Le passage complet n'a pas été refait après la correction.**

### Le blocage de `village-tabs`, pour A2

A2 cherchait un blocage sur `#status[hidden]` jamais reproduit. Il s'est reproduit le 14 novembre au soir, 14 fois sur 16, pour cette seule recette, GPU entre 79 et 94 %, pendant que `village`, `village-import` et les autres chargeaient en quelques secondes.

- Ce n'est pas le code : même blocage avec le code et la recette d'avant B1.
- Ce n'est pas `ambience: 0` : une variante sans ce réglage a chargé une fois, puis s'est bloquée.
- Ce n'est pas la mise en veille des fenêtres masquées : trois options de Chrome qui la désactivent n'ont rien changé (essai non conservé).
- Aucune erreur dans la console de la page, aucune requête échouée.

Ce que cette recette a de particulier : elle crée son contexte avec `browser.newContext` puis `context.newPage`, là où les autres appellent `browser.newPage`. Non creusé.

## Ce qui n'est pas couvert

- **Pas de moyen direct de choisir son outil** tant que la roue de Codex n'existe pas : on le prend là où il sert. Conséquence : près d'un arbre fruitier, « Secouer » passe toujours avant « Prendre · filet » ; un insecte posé sur un fruitier ne s'attrape que filet déjà en main.
- **Ranger l'outil** n'est possible que par `holdTool(null)` : la roue devra l'offrir.
- **Arrosoir en main sur une plante déjà arrosée** : la touche propose la pelle (pour déterrer). C'est la règle appliquée telle quelle ; à voir à l'usage.
- **Les modèles sont sommaires** (cylindres, tore, cône, lame extrudée), dans les couleurs du décor. Ils n'ont pas de poignée adaptée à la forme du gel : l'outil flotte à son flanc.
- **Le geste ne suit pas l'action dans le temps** : la prise est comptée à l'appui, le mouvement se joue ensuite.
- **Manette et doigt** : la prise passe par la même action que le clavier ; non vérifié séparément par une recette.

## Hors de ma zone, déclaré

- `src/runtime/village-session.ts` était réservé à Codex pour C2 et C4. Je l'ai pris pour la règle, inscrit dans l'état du plan. Codex n'avait rien d'en cours dans ce fichier : son travail local sur C1 touche `src/ui/village.ts`.
- Zone de Codex : `scripts/village-review-kit.mjs` (une aide `inHand`), les recettes `review-village-activities`, `-orchard`, `-garden`, `-tools`, `-frost`, `-herbarium` (prise de l'outil), `scripts/review-village-hand.mjs` (nouvelle) et une entrée dans `run-recettes.mjs`.
- `scripts/verify-village-store.ts` : la version attendue du module `tools`.

## Pour la roue (Codex)

- Lire : `session.tools()` → `{held: string | null, owned: string[]}`. Écrire : `session.holdTool(id | null)`, qui renvoie `false` si l'outil n'est pas dans les poches.
- L'invite d'action affiche déjà « Prendre · … » avec le verbe `Prendre`.
- Dans les poches (C2), « tenir » peut appeler `holdTool`.

## Questions au relecteur

1. L'ordre des trois passes : les mains nues avant le changement d'outil, est-ce le bon choix près des fruitiers ?
2. Faut-il qu'une sauvegarde en version 1 s'ouvre avec un outil déjà en main plutôt que mains vides ?
3. Les crochets `dataset.holdTool` et `dataset.swingTool` doivent-ils disparaître quand la roue existera ?
