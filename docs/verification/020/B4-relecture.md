# B4 — ancrage : note de relecture

Auteur : Opus (Claude Opus 5.5), branche `opus/020-b4`, empilée sur `opus/020-b3` (`b70e915`), 18 novembre 2026. Relecteur attendu : Codex Astra.

## Ce que fait le lot

### Ombres de contact sur l'île

**Le défaut trouvé.** Dans le village, les ombres de contact des gelées et des meubles posés étaient dessinées à y = 0, la hauteur du sol du salon. Le sol de la ville et de l'île est à 11,7 cm, celui des plateaux à 20,7 cm : **ces ombres n'ont jamais été visibles dans le village**, sous aucune version. Seule l'ombre portée du soleil (carte d'ombre, intensité 0,14, sur 1,2 m autour de la caméra) les posait au sol.

Ce qui change :

- **`groundHeight(île, x, z)`** (`packages/world/island.ts`, règle pure) : la hauteur du sol sous un point. Socle de la ville, prairie ou plage à son niveau, plateau un niveau plus haut, pente de la plage vers la mer. `null` au-dessus d'une rivière ou de la mer ouverte.
- **`src/graphics/contact-shadows.ts`** : en jeu, chaque ombre se pose sur ce sol, 0,8 mm au-dessus. Une gelée plus basse que ce sol (qui nage, dans un trou) n'en a pas. Hors village (salon, bassin), rien ne change.
- **Sous les arbres et les bonbons de l'île** (`island-land.ts`) : un disque sombre et doux au pied de chacun, en un seul appel de dessin, fixe.

### Trois réglages, chacun établi par l'image

| Réglage | Pourquoi |
| --- | --- |
| **Plus sombres** dans le village (force × 2,2, plafonnée à 0,92), pleines jusqu'à 40 % du rayon | Le jeu rend sa lumière avec un tone mapping AgX qui écrase un voile sombre posé sur un sol clair : à la force du salon, aucune ombre ne se voyait sur la prairie. Essai à opacité 0,6 constante : le sol à peine assombri. |
| **Plus larges** (× 1,7) | Vue de la caméra du jeu, une gelée cache le milieu de son ombre, et sa réfraction montre le sol sans l'ombre (elle lit l'image opaque, dessinée avant les ombres). Seul le pourtour se voit. |
| **Découpées en 8 × 8** | La courbure du monde (B2) déplace les sommets : un disque de deux triangles s'enfonçait au milieu sous le sol courbe et ne montrait que son bord, un trait sombre. Découpé, le disque le plus large reste à 0,03 mm de la courbe. |

Les disques des arbres font 2,6 fois la canopée : la canopée cache le sol autour du tronc, l'ombre doit déborder pour se voir.

### Le raccord de lumière entre la ville et l'île : mesuré, laissé tel quel

Mesure à la limite ouest de la ville, à quatre heures : luminance moyenne du sol de la ville et de la prairie juste à côté.

| Heure | Île (RVB) | Ville (RVB) | Rapport ville / île | Écart à 10 h |
| --- | --- | --- | --- | --- |
| 10 h | 193, 182, 157 | 208, 197, 182 | 1,090 | — |
| 23 h | 112, 104, 89 | 122, 114, 109 | 1,107 | **+1,6 %** |
| 6 h 30 | 168, 152, 125 | 191, 176, 157 | 1,158 | +6,2 % |
| 18 h 30 | 172, 155, 128 | 194, 179, 160 | 1,150 | +5,6 % |

Le rapport de 1,09 à 10 h est celui des couleurs : un sol pavé crème contre une prairie. Ce qui doit rester stable, c'est ce rapport d'une heure à l'autre. **Le critère du plan (10 h et 23 h sans marche) est tenu sans rien changer : 1,6 %.** À l'aube et au crépuscule, la ville est 6 % plus claire que l'île qu'à midi ; la nuit, la ville est un peu plus bleue (bleu +6 %). Je ne l'ai pas corrigé : une table de compensation calée sur cette mesure serait fragile, et l'écart reste sous ce qu'on remarque.

## Ce que les preuves établissent

### Test CPU : `scripts/verify-anchoring.ts`, 15 assertions

- `groundHeight` : ville, prairie, plateau, plage à leur niveau ; rien sur la rivière, la mer ouverte ou hors de l'île ; la pente de la plage juste au-delà du sable.
- Une gelée debout sur un plateau : son ombre sur le plateau. Une gelée qui saute au-dessus d'une prairie : son ombre reste sur la prairie, plus pâle et plus large. Une gelée qui nage : pas d'ombre. La même gelée au salon : ombre au sol du salon, à la force du salon. Au village, plus sombre et 1,7 fois plus large. Un banc dans la prairie : son ombre à son pied.
- Le disque découpé s'enfonce de 0,03 mm au plus sous la courbe, loin sous son relèvement de 0,8 mm. Non découpé, il s'enfonçait au-delà.

### Recette : `scripts/review-island-anchoring.mjs` (ajoutée au jeu `village`)

Sur la page du jeu, machine saturée (charge moyenne autour de 200). Chaque mesure compare la même vue avec les ombres puis sans (`dataset.contactOff`) :

| Vue | Pixels assombris |
| --- | --- |
| Un bosquet à l'ouest de la ville, entier | 6,3 % |
| Une bande de sol sous la gelée | 92 % |
| Sous un banc posé dans la prairie | 22 % |

Puis la limite ville-île aux quatre heures du tableau ci-dessus ; la recette exige un écart à 10 h de 5 % au plus à 23 h.

Images regardées : le bosquet avec et sans ombres (gelée posée au sol, troncs ancrés sous la canopée, banc), la limite à 10 h et 23 h.

### Suite `village`

Le 18 novembre, machine saturée (charge moyenne 193 au départ, GPU 84 %), trois sessions lançant des recettes en même temps :

- `npm run check` : vert (125 tests CPU dont `verify-anchoring`, build, `verify-dist`).
- `--set village` : **30 recettes sur 32**. Les deux échecs passent seuls une fois la charge retombée (charge 38–41, GPU 57–77 %) :
  - `village-keyboard` : l'invite « Ramasser » jamais apparue en 90 s, le blocage d'A2 déjà connu ;
  - `game-camera` : le joueur n'avait pas atteint la plage au relevé (il portait encore la coupe des maisons), la marche fragile sous charge déjà connue.

`--set tout` n'a pas été lancé, pour ne pas charger davantage une machine partagée par trois sessions.

## Ce qui n'est pas couvert

- **Les ponts et les socles de la ville** : `groundHeight` ne connaît que le socle. Une gelée sur un pont a son ombre dessinée sur le socle, sous le pont, cachée et pâlie.
- **Les meubles de l'île** viennent des solides posés ; un meuble posé sur un plateau suit la même règle.
- **Les habitants hors de vue** ont une ombre, dessinée comme les autres ; leur coût est celui d'un disque.
- **Aube et crépuscule** : l'écart de 6 % est mesuré, pas corrigé.
- **Cadence non mesurée.** Les ombres ajoutent un disque par arbre et par bonbon (44 en un appel) et des disques découpés en 128 triangles. Le GPU n'est pas redescendu sous 89 % de toute la journée.
- **La réfraction de la gelée ne montre pas l'ombre** sous elle : l'ombre est transparente, dessinée après l'image que la gelée réfracte. C'est pour cela que l'ombre déborde.

## Hors de ma zone, déclaré

- `scripts/review-island-anchoring.mjs` (nouveau) et une entrée dans `scripts/run-recettes.mjs` : zone de Codex.
- `scripts/tests.json` : une entrée.

`src/runtime/village-session.ts` n'est pas touché.

## Questions au relecteur

1. Les ombres sont-elles trop sombres sur la neige de l'hiver, où le sol est presque blanc ?
2. L'écart de 6 % à l'aube et au crépuscule mérite-t-il une correction ?
3. Faut-il donner à `groundHeight` les surfaces hautes de la ville (ponts), ou s'appuyer sur la physique ?
