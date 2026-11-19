# Caméra de jeu · Arrêt sur la plage · Relecture Astra

**Avis favorable au correctif. Le P2 de la fausse arrivée en mer est levé.** Sur deux parcours complets, la mascotte finit en appui sur le sable, dans le rayon de 8 cm, entièrement visible. Le nouveau contrôle rejette les deux positions en mer enregistrées lors des relectures précédentes.

Relecture de `codex/020-camera-plage` à `81aa39e`, lot `170d209` depuis `ba4c5ca`. La [note de Sol](camera-plage-relecture.md) et le diff portent sur la recette `game-camera`, ses captures numérotées et sa qualification. Les résultats ci-dessous viennent du serveur Portly Astra 5275.

## Deux parcours ordinaires

| Relevé | Premier passage | Deuxième passage |
| --- | --- | --- |
| GPU au lancement | 65 % | 76 % |
| Arrêts en ville et sur l’île | 6/6 et 4/4 | 6/6 et 4/4 |
| Positions visibles après découpe pendant la marche | 471/471 | 466/466 |
| Position finale (x, y, z), en mètres | (−3,061, 0,153, 0,409) | (−3,065, 0,153, 0,409) |
| Distance à la cible | 3,64 cm | 3,98 cm |
| Surface et visibilité à l’arrêt | Sable (1, 30), en appui, 1,00 avant et après découpe, aucun masque | Même résultat |

Types racine et packages verts, **115/115 tests CPU**. Dans chaque parcours, le balayage couvre 10 292 emplacements. Aucun ne descend sous le seuil de visibilité après découpe. Aucune erreur JavaScript ou de rendu relevée. Les douze captures de chaque passage ont été regardées. Sur la plage, la mascotte est sur la bande de sable entre l’eau rose et la prairie, sans terrain tramé devant elle. Le téléphone émulé (390 × 844) garde la mascotte à l’écran, avec une plongée de 45°. [Première arrivée](../../../artifacts/020/astra/camera-plage/game-camera/1/02-ile-4.jpg), [deuxième arrivée](../../../artifacts/020/astra/camera-plage/game-camera/2/02-ile-4.jpg) et [téléphone](../../../artifacts/020/astra/camera-plage/game-camera/1/03-telephone.jpg).

## Vérification des conditions d’arrivée

La mer commence à 12 cm de la nouvelle cible (−3,03, 0,39). L’herbe commence à 6 cm et entre donc dans le rayon de 8 cm. J’ai exercé les expressions de la recette livrée sur la grille réelle de l’île. À 7 cm du but sur l’herbe, l’arrêt est refusé. Sur le sable au centre, retirer l’appui suffit à refuser l’arrêt. Avec appui, une erreur de hauteur de 5 mm passe et une erreur de 7 mm échoue. À hauteur correcte sur le sable, 79 mm de distance passent et 81 mm échouent.

Sur les deux positions en mer archivées, la nouvelle règle refuse l’arrêt même en supposant la mascotte en appui. L’ancienne capture verte de `suites-vague2` est à 7,3 cm de la nouvelle cible et reste compatible avec l’arrivée. Celle de `suites-vague2-correctif`, également sur sable, est à 11,9 cm et tombe hors du nouveau rayon. [Grille, cas limites et positions archivées](../../../artifacts/020/astra/camera-plage/predicat.json).

## Défauts classés

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | Le défaut qui permettait de compter une arrivée en mer est levé. Aucun autre P2 relevé sur ce lot. |
| P3 | **La recette peut sortir à 0 sans la capture finale de la plage.** Dans `scripts/review-game-camera.mjs`, lignes 102 à 105, le compteur avance avant l’écriture de l’image. Si cette écriture échoue, l’exception est consignée comme « arrêt manqué » et le parcours continue. Les assertions finales acceptent alors simultanément 4/4 arrêts d’île et une étape manquée. Faire échouer la recette quand une capture exigée n’a pas été écrite, en conservant l’erreur dans le rapport. |

Deux essais indépendants, GPU à 87 puis 82 %, utilisent un dossier de sortie neuf où le nom `02-ile-4.jpg` est déjà occupé par un répertoire. Dans les deux cas, Playwright reçoit une vraie erreur d’écriture `EISDIR`, les onze autres images existent et la recette rend le code 0. [Premier témoin](../../../artifacts/020/astra/camera-plage/capture-impossible/1/review.json) et [rejeu](../../../artifacts/020/astra/camera-plage/capture-impossible/2/review.json).

## Limites

Cadence non mesurée. Pas d’essai sur téléphone physique ni de build de distribution dans cette relecture. Les 30/30 recettes village figurant dans la note de Sol viennent de sa campagne. La cause physique des anciennes dérives vers la mer reste indéterminée. La qualification porte sur l’arrêt de plage de cette île.
