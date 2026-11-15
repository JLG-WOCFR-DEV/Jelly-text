# B2 — courbure du monde : note de relecture

Auteur : Opus (Claude), branche `opus/020-b2` (empilée sur `opus/020-b1`, `79ffc07`), 14 novembre 2026. Relecteur attendu : Codex.

## Ce que fait le lot

En jeu, dans le village, le monde s'enroule comme un rondin sous la caméra : chaque point descend de **0,2 m par mètre carré** de distance, au nord comme au sud de la ligne que regarde la caméra. À un mètre, 20 cm ; à trois tuiles, 1,5 cm. L'horizon apparaît en haut de l'image (à 2,9 % sous le bord sur un écran large, à 13 % sur un téléphone tenu droit) et les maisons lointaines basculent derrière lui.

Hors du jeu (éditeur, pose de meubles, intérieur de la maison), la courbure vaut zéro. Elle arrive et repart en fondu, jamais d'un coup.

## Comment

### La règle : `src/graphics/world-bend.ts` (nouveau)

La chute ne dépend que de la coordonnée z monde du point. Un objet et le sol sous lui ont le même z : ils descendent ensemble. **Rien ne flotte ni ne s'enfonce tant que toutes les matières sont courbées et que les faces sont assez fines.** Le lot tient donc à trois choses.

**1. Toutes les matières, par deux voies.**

- **Projetée** (70 matières sur 74) : seule la position à l'écran est courbée. Les positions monde et vue restent vraies : éclairage, ombres, brouillard, eau et règles en coordonnées monde sont intacts ; la passe d'ombre, qui dessine avec sa propre matière, voit la géométrie vraie. La règle est posée en remplaçant `setupModelViewProjection` de la matière ; sur une matière classique (le modèle de la ville), three recopie cette propriété sur la matière à nœuds qu'il construit.
- **Déplacée** (4 matières : la gelée, les bulles, les bonbons translucides) : three projette le rayon réfracté avec les matrices de la caméra pour lire ce qu'il y a derrière. Cela ne tombe sur les bons pixels que si la position monde de la matière est elle-même la position courbée. Ces matières déplacent donc leurs sommets (`positionNode`), projettent leur ombre depuis leur vraie place (`castShadowPositionNode`) et la reçoivent là aussi (`receivedShadowPositionNode`).

Avec une courbure nulle, les deux voies ajoutent un zéro exact.

`dress(scene, camera)`, appelé avant chaque rendu et avant la première compilation, courbe toute matière pas encore vue : les matières créées plus tard (jumelles de B1, objets posés, habitants) sont prises à leur première image.

**2. Des faces fines : `src/graphics/slice-geometry.ts` (nouveau).** La courbure est appliquée sommet par sommet ; à travers une face, elle est interpolée en ligne droite. Le socle de la ville n'avait que quelques grands triangles : il descendait d'un bloc, d'une quinzaine de centimètres, et le sol posé dessous apparaissait par-dessus. Le décor immobile est donc **découpé en bandes de 10 cm du nord au sud** (plans z = n × 10 cm, en coordonnées monde), tous attributs interpolés (coordonnées de la carte de lumière, couleurs, normales). Écart maximal à la courbe : courbure × (bande / 2)² = **0,5 mm**, quelle que soit la distance. Sont découpés : le modèle de la ville et ses détails, le sol, les rivières et la mer de l'île. Les maillages instanciés et animés, à petites faces, ne sont pas touchés.

**3. Ce que la courbure fait entrer dans l'image.** Un objet loin devant se tient au-dessus du vrai cône de vue de la caméra ; la courbure le fait descendre dans l'image. three l'aurait élagué. Tant que la courbure dure, `dress` désactive l'élagage des objets que la courbure amène en vue, et le rend ensuite. Le tri des habitants hors champ (`runtime.ts`) descend de même.

### Ce qui doit suivre la courbure

- **La ligne de visée de B1** (`sight-line.ts`) : un toit gêne là où l'œil le voit. Le cône du masque est calculé sur la position courbée ; la règle « jamais le sol » garde les hauteurs vraies. Le choix des maillages et la sonde suivent : la sonde découpe chaque ligne de visée en quatre tronçons, qui épousent l'arc dans le monde vrai au millimètre.
- **Le pointeur** (`src/input.ts`) : un rayon est lancé contre le monde vrai, alors que l'écran montre le monde courbé. `worldBend.cast` remonte le rayon de la chute à la profondeur visée ; la profondeur étant l'inconnue, il parcourt le rayon par pas, garde le premier point touché cohérent avec la profondeur supposée, puis l'affine. Une estimation unique manquait un corps de 6 cm près de l'horizon.
- **Les caustiques** : three transmet le `positionNode` de la gelée aux passes à matière de remplacement. Celle des caustiques est dessinée depuis la lumière, dans le monde vrai : la courbure est mise à zéro le temps de cette passe (`worldBend.flat`).

### Trois fausses routes, pour le relecteur

1. **`vertexNode`**, le point d'accroche prévu par three pour la position à l'écran : dès qu'il est posé, three reconstruit la position vue à partir de la position écran dans le fragment, et l'éclairage du soleil se dérègle. D'où `setupModelViewProjection`.
2. **`positionWorld` dans la projection** : ce nœud est construit une fois par étape. Le demander depuis la projection laisse le fragment avec une position jamais remplie. La profondeur monde est calculée directement (`modelWorldMatrix × positionLocal`).
3. **`updateWorldMatrix(true, false)`** ne recalcule plus une matrice monde déjà calculée (three r188). Le modèle de la ville, chargé à part, gardait ses matrices d'avant sa mise en place : il était découpé à la mauvaise échelle (bandes de 18 cm). Le découpage force les matrices depuis la racine.

## Ce que les preuves établissent

### Test CPU : `scripts/verify-world-bend.ts`, 95 assertions

| Sujet | Ce qui est vérifié |
| --- | --- |
| Règle | nulle hors jeu ; fondu ; valeur exacte ; symétrique ; un objet posé à 0, 5 ou 36 cm du sol reste à cette hauteur à 0,1, 0,5, 1 et 3 m |
| Deux voies | écrites avec les matrices, sur un maillage tourné et mis à l'échelle : même pixel à l'arrondi près |
| Découpage | un sol de deux triangles de 6,4 m s'écarte de la courbe de 20 cm et plus ; découpé, **0,5 mm au plus, à 3 m compris** ; aire inchangée ; carte de lumière et normales interpolées ; pas de fissure sur l'arête partagée (maillage indexé ou non) ; groupes de matières conservés ; un objet fin n'est pas touché ; un maillage instancié non plus |
| Matières | classique et à nœuds par la voie projetée, même règle ; `vertexNode` laissé libre ; gelée et verre par la voie déplacée, avec leurs deux nœuds d'ombre ; une seule reconstruction ; l'audit nomme une matière oubliée |
| Élagage | une bande devant la caméra n'est visible que courbée (à partir de 0,73 m) ; l'objet qui s'y trouve est dessiné ; ce qui reste hors champ est élagué ; tout est rendu à l'arrêt |
| Pointeur | points du sol retrouvés à 0,1 mm jusqu'à 0,9 m (5 cm toléré à 1,2 m, où le rayon rase le sol) ; cinq corps, dont un sur un plateau et un à 1,1 m, touchés sous le pointeur à moins de 1 mm ; de deux corps alignés, celui de devant ; rien dans le ciel |
| Ligne de visée | un toit vu sur la ligne s'ouvre bien qu'il se tienne au-dessus ; un objet réellement sur la droite, vu plus bas, ne cache rien ; la sonde suit l'arc ; le bon maillage porte la coupe |
| Cadrage | horizon à 14,7 tuiles, 2,9 % sous le bord haut ; plus bas sur téléphone ; invisible avec une courbure faible |

### Recette : `scripts/review-world-bend.mjs` (ajoutée au jeu `village`)

Quatre lieux (ville, île, derrière une maison, téléphone), chacun photographié courbé puis à plat, plus l'éditeur :

| | Résultat |
| --- | --- |
| Matières dessinées, toutes courbées | 74 ou 75, dont 4 par la voie déplacée ; **aucune oubliée** |
| Plus longue face du nord au sud | 10 cm (le sol sous la ville) |
| Écart maximal à la courbe | **0,5 mm** (critère du plan : 5 mm à 3 m) |
| Joueur visible, monde courbé | oui aux quatre lieux ; derrière la maison, le décor le cache et s'ouvre |
| Éditeur | courbure nulle, aucun élagage désactivé, matières prêtes |
| Triangles ajoutés par le découpage | 34 206 (le modèle de la ville en compte environ 230 000) |

La recette de B1 repasse avec le monde courbé : balayage des 10 292 lieux, joueur visible sur 87,1 % avant la coupe, **100 % avec** ; tours de la ville et de l'île à 100 %.

Images regardées, courbées et à plat : la ville (bord du socle devenu courbe, maisons et habitants posés sur le sol, ombres attachées), l'île (arbres lointains plus bas, pieds et ombres ensemble), derrière la maison (toit ouvert), le téléphone (horizon et ciel en haut de l'image).

### Suite complète

Sur le code livré, le 14 novembre :

- `npm run check` : vert (121 tests CPU dont `verify-world-bend` et `verify-game-camera`, build, `verify-dist`).
- `--set tout` : **36 recettes sur 36**, GPU de la machine à 62 % au départ et 68 % à la fin, 27 minutes.

### Cadence : `--set performance`, GPU libre (3 % au lancement)

Première mesure de cadence depuis A5. Elle porte sur le code de cette branche, donc aussi sur A5, A6 et B1.

| Qualité | Jour (10 habitants) | Nuit calme | Festival |
| --- | --- | --- | --- |
| auto | 16,7 ms, p95 18,4 | 16,7 ms, p95 18,6 | 16,7 ms, p95 18,5 |
| équilibrée | 16,7 ms, p95 18,4 | 16,7 ms, p95 18,6 | 16,7 ms, p95 18,5 |
| éco | 16,7 ms, p95 18,5 | 16,7 ms, p95 18,6 | 16,7 ms, p95 18,6 |

Médiane puis 95e centile de la durée d'une image ; trois minutes par mesure en auto et équilibrée (10 790 images), trente secondes sinon. Budget de la recette : 20 ms. **Les neuf mesures passent** ; le budget du plan (« `village-performance` ne régresse pas ») est tenu pour B1 et B2.

## Ce qui n'est pas couvert

- **Le critère des 5 mm est établi par le calcul, pas par l'image.** Le test borne l'écart d'une face à la courbe ; la recette constate que toute matière dessinée porte la règle et qu'aucune face ne dépasse 10 cm. Aucun comptage de pixels ne mesure un objet par rapport au sol.
- **Cadence en jeu, courbure active : non mesurée.** `village-performance` (ci-dessus) mesure le village dans l'éditeur, où la courbure vaut zéro : elle couvre le coût commun (matières prêtes, 34 206 triangles de plus), pas les objets dessinés sans élagage en jeu (33 en ville). Le découpage n'a pas d'interrupteur : pas de mesure A/B possible comme pour B1.
- **Le cadrage de B1 compte ses 8 tuiles à plat.** Courbé, le bord haut regarde au-delà de l'horizon : on voit jusqu'à 14,7 tuiles, de plus en plus écrasées. À trancher avec la force de la courbure (une constante, `BEND.curve`).
- **Étiquettes de l'interface** (`village-session.ts`, réservé à Codex) : la bulle de cible et celle de dialogue projettent un point du monde sans la courbure. À portée de main l'écart est de 1 à 8 mm ; pour une étiquette lointaine, `worldBend.drop(z)` donne la correction.
- **Le regard de la mascotte vers le pointeur** (`mascot.ts`) et la caresse en survol (`runtime.ts`) projettent aussi sans la courbure.
- **Fissures possibles d'un demi-millimètre** là où une grande face découpée touche une petite face non découpée : même matière des deux côtés, sol dessous. Non observé sur les images.
- **Décor immobile** : une géométrie est découpée pour la place qu'elle occupe au chargement.
- **Ombres lointaines** : la carte d'ombre suit la caméra sur 1,2 m ; ce que la courbure révèle au-delà n'a pas d'ombre portée, comme avant.

## Hors de ma zone, déclaré

- `src/input.ts` (hors des deux zones) : un point d'accroche `bend` et trois appels, pour que le pointeur vise juste.
- `scripts/review-world-bend.mjs` (nouveau) et une entrée dans le jeu `village` de `scripts/run-recettes.mjs` : zone de Codex.
- `scripts/tests.json` : une entrée. `scripts/verify-water-materials.ts` : l'assertion « rivière de la ville en 12 sommets » devient « un seul appel de dessin, découpée en bandes et pas plus fin ».

`src/runtime/village-session.ts` n'est pas touché.

## Questions au relecteur

1. La force (0,2) : assez pour sentir le monde rond, pas trop pour l'interface et le pointeur ?
2. Faut-il recompter les « six à huit tuiles » de B1 avec la courbure, ce qui rapprocherait la caméra ?
3. Les étiquettes de C2 et C4 doivent-elles suivre la courbure dès maintenant ?
4. `setupModelViewProjection` remplacé sur chaque matière : vois-tu un cas où three l'ignore (matière de sprite, de ligne) ?
