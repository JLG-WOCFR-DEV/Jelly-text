# Placement de l'herbier sans bloquer le chargement — 24 octobre 2026

Suite à l'[herbier livré le 23 octobre](../herbier-praline-2026-10-23/README.md). Le placement initial et les recalculs après aménagement utilisent maintenant un Worker local. La compilation et la première image du village n'attendent plus la grille de navigation. Les feuilles apparaissent dès que leurs positions ont été qualifiées.

## Cause et changement

Le cas minimal était un appel à `new HerbariumPlacement().resolve(createVillageDocument())` : **380 ms synchrones** sur ce Mac, sans tour de boucle d'événements (Portly `tmp_79dfca50`, test rouge avec un budget de 50 ms). Une mesure séparée a relevé environ 120 ms pour construire la grille et 156 ms pour trois chemins, contre 1,1 ms pour trois contrôles de sol (`tmp_f42e88c1`). Les mesures historiques de plusieurs secondes dépendaient de la charge de la machine ; elles restent dans le bilan du 23 octobre.

Le même solveur et son cache de corridors restent dans `herbarium-placement.worker.ts`. Le fil principal envoie un instantané de la composition et reçoit les positions. Il n'exécute aucun placement coûteux, même en cas d'échec du Worker. L'intégration utilise le [format Worker natif pris en charge par Vite](https://vite.dev/guide/features.html#web-workers), avec un fichier local inclus au build.

Un seul calcul est actif. Les modifications intermédiaires sont regroupées ; seul le document le plus récent est envoyé ensuite. Un changement géométrique masque immédiatement les anciennes feuilles, puis un identifiant de requête empêche toute réponse obsolète de les réafficher. Renommer la scène, changer l'heure ou la qualité n'envoie aucune nouvelle grille. Les personnages mobiles sont exclus de l'instantané. Fermer le runtime détache les événements et termine le Worker, une seule fois.

Les règles de l'herbier, ses sauvegardes et les critères de marche et de sol sec restent ceux qualifiés au 23 octobre. Cette optimisation libère le fil principal ; elle ne revendique pas une réduction du temps CPU nécessaire au solveur.

## Vérifications

- **28 assertions du client** : requête initiale immédiate, boucle d'événements disponible pendant l'attente, cache, regroupement des modifications, réponses obsolètes, fermeture pendant le calcul, erreurs de construction/envoi/réponse, reprise après changement géométrique et composition de 128 objets.
- Les **117 assertions** de l'herbier restent dans `npm run test:herbarium` avec les nouveaux tests de chargement.
- Recette Chrome dédiée : trois meubles couvrent les trois emplacements initiaux. La scène est validée avant chargement. Le test retient l'envoi au Worker, constate la fin du chargement et ouvre/ferme réellement le carnet pendant cette attente. Il libère ensuite le calcul réel, vérifie les tours de boucle et les images affichées, puis compare exactement les positions reçues avec le solveur CPU et contrôle le sol sec.
- La recette `village-herbarium-loading` rejoint les ensembles `village` et `tout`. `verify-dist.mjs` contrôle que le Worker de production est bien empaqueté et référencé localement.

Première qualification Chrome en développement (`tmp_dbdda1fc`) : **0,1 ms pour poster le message**, **582,5 ms de calcul en arrière-plan**, **35 images et 73 tours de minuterie** pendant ce calcul. Le carnet reste utilisable avant son résultat. Ces mesures ne sont pas un temps de chargement complet de l'application.

`npm run check` a réussi (Portly `tmp_9ce00195`, 204 s) : tests généraux, textures, formes, bassin, typage, build et contrôle des 48 fichiers de distribution. Build : `index-BOYvusOW.js`, avec `herbarium-placement.worker-DVGom0eu.js` de 19,99 ko. Les avertissements antérieurs sur la taille des chunks et l'import de la bibliothèque restent présents.

Sur le build de production, `npm run test:herbarium` réussit avec 28 + 117 assertions. Les requêtes du client de test prennent 0,10 ms pour le village initial et 0,12 ms pour une composition de 128 objets. Le transport de ces tests est un double contrôlé ; le calcul réel et le fichier de production sont vérifiés séparément dans Chrome.

La recette de chargement de production réussit : **0,2 ms pour poster le message**, **488,7 ms de travail en arrière-plan**, **29 images et 74 tours de minuterie** avant la réponse, un seul calcul envoyé. Le village et le carnet sont utilisables avant cette réponse. Les trois positions reçues sont identiques au calcul CPU, y compris après obstruction des emplacements initiaux. [Rapport Chrome](loading.json), [village pendant l'attente](01-village-en-attente.jpg), [feuilles après le calcul](02-feuilles-replacees.jpg).

Le parcours complet de l'herbier réussit sur ce build en 81,2 s, sans erreur JavaScript : marche au clavier, observation partielle puis rechargement et changement de jour, goûter, cadeau unique, installation/rotation/annulation/rétablissement, partage, poches pleines et courrier, téléphone simulé 390 et 320 px en Éco/mouvement réduit, promenade en hiver et pêche près du salon. [Rapport du parcours](herbarium.json).

La qualification finale de production réussit dans Portly `tmp_9f2d6cac` (357 s, sortie 0), avec les assertions ciblées, le chargement, le parcours complet et les six profils de cadence. Mesures WebGPU à 1280 × 860, 180 images par profil après chauffe, sans autre recette en parallèle. [Rapport de cadence](performance.json) :

| Profil | Habitants dehors | Médiane | p95 |
| --- | --- | --- | --- |
| Auto, jour | 3 | 16,7 ms | 18,6 ms |
| Auto, nuit | 3 | 16,7 ms | 18,6 ms |
| Équilibrée, jour | 3 | 16,7 ms | 18,3 ms |
| Équilibrée, nuit | 3 | 16,7 ms | 18,7 ms |
| Éco, jour | 2 | 16,7 ms | 18,3 ms |
| Éco, nuit | 2 | 16,7 ms | 18,5 ms |

Les six profils restent sous le budget de 20 ms sur ce Mac. Les vues tactiles sont des émulations Chrome, pas des mesures sur téléphone physique. L'aperçu temporaire a été arrêté après qualification ; le serveur de développement existant est conservé.

## Limites

Le calcul continue à consommer du CPU dans le Worker ; son temps dépend du décor et de l'appareil. Les feuilles attendent la validation de leurs positions, et sont momentanément masquées lorsqu'un aménagement change. Un échec du Worker laisse le reste du village jouable et n'entraîne ni boucle de relance à chaque image ni calcul synchrone de secours. Un nouveau changement géométrique permet une nouvelle tentative.
