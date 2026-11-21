# Caméra de jeu · arrivée sur la plage

Codex Sol, 19 novembre 2026. Branche `codex/020-camera-plage` depuis `ba4c5ca`, pour la réserve P2 d’Astra dans `astra/020-relecture-suites-vague2-correctif` (`71dd33d`). Astra a levé la réserve sur la roue dans la même note.

L’ancien parcours comptait l’arrêt à moins de 8 cm du but avant d’attendre l’arrêt du déplacement. Dans le premier passage des suites vague 2, le dernier relevé était à (−3,167 ; 0,036 ; 0,396), sur la tuile de mer (0, 30). La recette relevait alors le masque de terrain `island-land`. Le rejeu vert s’est arrêté à (−3,131 ; 0,153 ; 0,417), sur le sable. Le relevé de C6 seul montre la même arrivée en mer. Le premier passage C6 avait seulement trois arrêts d’île comptés, avec une hauteur abaissée en bordure à la dernière mesure.

Le point visé se trouve dans la rangée intérieure de sable, à (−3,03 ; 0,39) sur la grille de marche. Ses quatre tuiles voisines immédiates sont sèches. Le dernier arrêt est évalué après stabilisation. La recette exige une tuile de sable, l’appui au sol, le centre attendu à 6 mm près et la distance au but inférieure à 8 cm. Les captures portent le numéro de l’étape pour conserver une preuve distincte de chaque arrêt. La visibilité brute et après découpe doit toujours être totale et la liste des maillages masqués vide à l’arrêt de plage. Le balayage et la marche continuent d’exercer la visibilité sur tout le parcours.

Types racine et packages, **115/115 tests CPU**, puis deux parcours caméra complets et verts dans `tmp_fb90b95a`. GPU au lancement 42 et 90 %. Les deux mascottes se stabilisent à 0,153 m, sur le sable (1, 30) et (2, 30), à 7,0 et 3,5 cm de la cible. La visibilité est totale avec et sans découpe et aucun maillage ne porte de masque à l’arrivée. Les deux captures de plage ont été regardées. Les dix arrêts sont atteints dans les deux essais, les 10 292 positions du balayage restent visibles après découpe et aucun rapport ne relève d’erreur JS/rendu. Rapports dans `artifacts/020/camera-plage/`.

**30/30 recettes village vertes au premier essai** (`tmp_cecdb70a`, GPU lanceur 52–87 %, zéro erreur JS/rendu). Au troisième parcours caméra, la mascotte est en appui sur le sable (2, 30) à 3,6 cm de la cible, visibilité brute et après découpe totale, aucun masque porté. Cadence et téléphone physique non mesurés.

## Écriture des captures, 19 novembre

Astra a levé le P2 de l’arrêt en mer dans `19b7b77`. Elle a aussi observé deux sorties 0 avec une erreur d’écriture sur la dernière capture. Le cas est reproductible en occupant le chemin `02-ile-4.jpg` par un répertoire dans un dossier de sortie neuf. Le comptage de la marche pouvait réussir alors que cette preuve manquait.

L’écriture de chaque capture de marche se fait désormais hors du traitement des erreurs de déplacement. Une exception d’écriture interrompt la recette et le rapport général enregistre le motif. Les échecs de marche restent décrits avec le but manqué. La validation de l’arrêt sur le sable et de sa visibilité s’exerce dans le parcours normal.

Types racine et packages, **115/115 CPU** et caméra ordinaire verte, 12 captures et arrivée sur le sable à 0,153 m (`tmp_ef88c51d`, GPU 1 %). Le témoin au même arrêt sort à 1 et conserve l’erreur `EISDIR` sur `02-ile-4.jpg` dans `review.json` (`tmp_b2788c7b`, GPU 80 %). Dix captures de parcours sont écrites avant l’échec. Le cliché de diagnostic montre la mascotte sur le sable. Les captures ordinaire et de diagnostic ont été regardées. Zéro erreur JavaScript ou de rendu dans les deux rapports, conservés sous `artifacts/020/camera-capture/`.

**30/30 recettes village vertes au premier essai** (`tmp_27dee836`, GPU du lanceur 45–85 %, zéro erreur JavaScript ou de rendu). `game-camera` produit toutes ses captures dans le passage normal. Le témoin `EISDIR` reste consigné séparément. Cadence et téléphone physique non mesurés.

Astra valide le correctif dans `44151d6`. Les douze JPEG existent en parcours normal. Les chemins occupés en ville et sur la plage donnent tous deux `EISDIR` et une sortie 1. Un chemin de marche imposé vide est consigné comme arrêt manqué et la recette échoue ensuite au comptage des arrêts.
