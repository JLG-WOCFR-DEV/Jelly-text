# À-coup de la Mini-ville à quatre mascottes — 19 et 20 octobre 2026

## Symptôme

`scripts/review-ville.mjs` mesure trois fenêtres de 180 images avec quatre mascottes dans la Mini-ville. Sur deux passages consécutifs, l'une des trois fenêtres est montée à environ 33 ms de p95 (32,4 et 33,3 ms). Les deux autres restaient entre 17,2 et 17,6 ms, et la médiane valait 16,7 ms. Avec une seule mascotte, aucun pic. Le motif se répétait : une rafale de quelques images à deux trames (environ 0,3 s), pas du bruit isolé.

## Cause

Le rendu n'était pas en cause. C'était **la physique, sur le fil principal** : le calcul des empreintes de contact latéral contre les solides de la ville.

`updateSolidContacts` (`src/physics/solid-contact.ts`) parcourt **tous** les solides de la scène, pour chaque corps, à chaque sous-pas. La ville en compte 236. Le pas fixe vaut 1/240 s, soit quatre sous-pas par image à 60 Hz. Pour chaque solide dont la tranche de hauteur croise la mascotte, la fonction appelait `bodyFootprint`. Pour une mascotte non « goutte » (le fantôme par défaut), ce calcul est une **bissection de 24 pas** dans le SDF de la forme (`mascotRestPoint` → `profileDistance` → `sdEllipsoid`). Elle tournait même pour une maison située de l'autre côté de la rivière, que le test `overlap<=.0001` rejetait juste après.

À quatre mascottes, ce travail occupait l'essentiel de l'image et laissait très peu de marge sous la trame de 16,7 ms. Il suffisait alors d'un incident (GC mineur, tâche du navigateur, autre processus de la machine) pour qu'une image manque la trame. L'accumulateur de `HybridEngine.step` rattrape ensuite le retard : l'image suivante exécute huit sous-pas au lieu de quatre, donc deux fois plus de contacts. Elle manque la trame à son tour, et ainsi de suite jusqu'à ce que le retard soit résorbé. D'où la rafale de 0,2 à 0,3 s d'images à 33 ms. Avec une seule mascotte, le coût est quatre fois plus faible et le rattrapage tient dans la trame.

Les autres pistes ont été écartées par la mesure :
- **ombres et caustiques** : la sonde par image (voir Méthode) montre que `lighting.invalidateShadow()` ne se déclenche que pendant les six premières secondes, quand les mascottes se posent. Ensuite, plus aucune mise à jour d'ombre ni de caustiques ;
- **qualité adaptative** : `data-caustic` reste à 512 pendant les rafales. Il ne descend qu'après, sous une charge extérieure prolongée ;
- **compilation de shaders, GC majeur, greffes, bulles, chargements différés** : aucun changement de `geometries`, `textures`, `grafts`, `freeBubbles` ou `bodyEvent` ne coïncide avec les rafales. La trace Chrome ne contient aucun GC majeur, seulement des scavenges de 0,3 à 0,5 ms (plus un de 10 ms sous charge).

### Preuve (profil CPU Chrome, 20 s, quatre mascottes, même serveur)

| | avant | après |
|---|---|---|
| Fil principal occupé | 20 104 / 20 211 ms (99,5 %) | 5 223 / 20 206 ms (26 %) |
| `updateSolidContacts` (inclusif) | 72,2 % | 0,2 % |
| Images > 25 ms sur 20 s | 104 (de 205 à 498 sur d'autres passages) | 3, dont l'image d'amorçage de 200 ms |
| Charge moyenne de la machine | 29 | 38 |

La machine était très chargée pendant ces profils (un simulateur iOS, un émulateur Android et le Chrome sans interface d'un autre projet). Les valeurs absolues sont donc gonflées, mais la comparaison penche dans le sens défavorable au correctif : il a été mesuré sous une charge plus forte.

En Node, hors navigateur, avec les 236 solides réels et quatre fantômes au repos, un sous-pas de `world.step` passe de 12,8 ms à 0,58 ms, sous charge lui aussi. Le seul `updateSolidContacts` des quatre corps passe de 7,65 ms à 0,17 ms.

## Correctif

Dans `src/physics/solid-contact.ts` :
- `maxBodyFootprint(sample)` donne une borne supérieure de `bodyFootprint`, toutes directions confondues :
  - pour une forme, la boîte conservatrice `mascotShapeBounds`, que la bissection ne peut pas dépasser ;
  - pour une goutte ou une lettre, le grand axe de l'ellipse ;
  - avec une marge d'un millième contre les arrondis ;
- `updateSolidContacts` ignore un solide dès que `reach - distance <= .0001`. La bissection n'est donc payée que pour les solides réellement à portée. Le résultat est **identique** : un solide hors de portée aurait de toute façon été rejeté par `overlap<=.0001` ;
- `body.toSample()` n'est plus reconstruit pour chaque solide, mais seulement après une poussée qui déplace le centre. Le comportement reste le même.

Aucun fichier de la liste protégée n'a été modifié : ni `world.ts`, ni `solids.ts`, ni `mascot-control.ts`, ni `src/sdf/*`, ni `src/engines/*`.

## Vérifié

- Équivalence avant/après, avec un script jetable : 12 000 états aléatoires près des 236 solides de la ville, pour les six formes, la goutte sans forme et les lettres, avec écrasement, lacet, échelle, aspiration et souplesse aléatoires, sur trois sous-pas. Les positions, les vitesses et les empreintes (`dents`) sont identiques au bit près à l'ancienne fonction, dont 6 310 cas avec contact réel. La borne tient sur 768 000 directions.
- `scripts/verify-solid-contact.ts` vérifie désormais, pour chaque forme, la goutte et une lettre, dans trois poses, que la portée borne l'empreinte réelle sans être plus de deux fois trop large. L'étoile, dont la boîte est la plus lâche, est à 1,65.
- `npm run check` est vert (sortie 0, `verify-dist` compris).
- `review-ville` le 20 octobre, de 14 h 32 à 14 h 39, sur le serveur du worktree (port 5291, commit 015029b), puis un témoin sans correctif sur `Jelly Text/dev` (port 5273, c048a75). Trois fenêtres de 180 images par cas, p95 en ms, médiane 16,7 partout. Détail dans `review-ville.json` :

  | passage | charge au départ | 1 mascotte | 4 mascottes | recette |
  |---|---|---|---|---|
  | correctif 1 | 4,3 | 18,2 · 18,4 · 18,5 | 18,3 · 18,4 · 18,3 | verte |
  | correctif 2 | 2,9 | 18,6 · 18,5 · 18,2 | 18,4 · 18,1 · 18,5 | verte |
  | correctif 3 | 7,8 | 18,3 · 18,4 · 18,1 | 18,3 · 18,4 · 18,4 | verte |
  | témoin sans correctif | 5,7 | 18,3 · 18,2 · 18,2 | **33,4 · 33,5** · 18,4 | rouge : deux fenêtres au-dessus de 20 ms |

  Les neuf fenêtres à quatre mascottes avec correctif restent sous 20 ms (au plus 18,5 ms), au même niveau qu'avec une mascotte. Le passage 3 a démarré à une charge de 7,8, un peu au-dessus du seuil de 6 : il reste vert. Le témoin reproduit le défaut dans les mêmes conditions.

## Méthode

- Sonde Playwright (Chrome installé, `headless: false`). Elle charge la même fixture que la recette (quatre fantômes, fusion désactivée), puis enregistre à chaque `requestAnimationFrame` l'horodatage et l'état de `canvas[data-engine]` : `caustic`, `geometries`, `textures`, `grafts`, `freeBubbles`, `bodyEvent`, etc.
- Instrumentation temporaire de `render()`, non commitée : pour chaque image, `changed`, l'ombre à mettre à jour, les caustiques sales, les mascottes isolées et leurs poses.
- Trace Chrome (`devtools.timeline`, `v8.gc`, `gpu`) et profil CPU (`Profiler.start`, échantillonnage 200 µs), agrégés par fonction.
- Banc Node : `JellyWorld` avec `sceneSolids` de la ville, quatre puis un fantôme posés, 2 400 sous-pas chronométrés.
- Le temps GPU (`src/graphics/gpu-timing.ts`) ne couvre que les passes de calcul du maillage. Il n'a pas été nécessaire : le profil CPU montrait déjà le fil principal saturé par la physique.
