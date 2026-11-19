# Caméra · Écriture des captures de marche · Relecture Astra

Relecture de `codex/020-camera-plage` à `7fa1043`, correctif `ec01d35` depuis `81aa39e`. Le diff déplace l’appel à `shot` après le traitement des erreurs de marche, dans les deux parcours de `scripts/review-game-camera.mjs`. Le rapport général reçoit désormais l’exception d’écriture. Les deux autres fichiers du diff sont la [note de Sol](camera-plage-relecture.md) et le plan.

## Parcours ordinaire sur le serveur Astra 5275

Les deux projets TypeScript et les **115/115 tests CPU** passent. La recette `game-camera` passe au premier lancement navigateur, GPU à 1 %. Les six arrêts en ville et les quatre sur l’île sont atteints. Les dix captures numérotées sont des fichiers JPEG distincts. Avec le départ et le téléphone, les douze captures annoncées dans le rapport existent et ont été regardées.

Les 10 292 positions du balayage et les 599 relevés de marche (413 en ville, 186 sur l’île) gardent la mascotte en vue après découpe. À la plage, elle repose à 0,153 m sur la tuile de sable (1, 30), à 3,42 cm de la cible. Les visibilités brute et après découpe valent 1,00. Aucun maillage masqué à cet arrêt. À 390 × 844, le téléphone émulé conserve une plongée de 45° et 4,5 tuiles de large. [Rapport](../../../artifacts/020/astra/camera-captures/normal/review.json), [plage](../../../artifacts/020/astra/camera-captures/normal/02-ile-4.jpg) et [téléphone](../../../artifacts/020/astra/camera-captures/normal/03-telephone.jpg).

## Deux erreurs d’écriture réelles

Sur `81aa39e`, deux exécutions sortaient à 0 avec une erreur `EISDIR` sur la dernière capture de plage. Sur `7fa1043`, j’ai placé un répertoire au nom de l’image dans un dossier de sortie neuf. La recette officielle et le jeu servi à Chrome sont ceux de la branche livrée. [Ancien faux vert](../../../artifacts/020/astra/camera-plage/capture-impossible/1/review.json).

| Chemin occupé | GPU | Verdict et preuves |
| --- | ---: | --- |
| `02-ile-4.jpg` | 60 % | **Code 1.** Le champ `failure` donne `EISDIR` et le chemin de la plage. Dix captures de parcours précèdent l’échec. La vue téléphone n’est jamais atteinte. Le cliché de diagnostic montre la mascotte sur le sable. [Rapport rouge](../../../artifacts/020/astra/camera-captures/plage/review.json) et [diagnostic](../../../artifacts/020/astra/camera-captures/plage/failure-page-1.jpg). |
| `02-ville-2.jpg` | 43 % | **Code 1.** Même erreur sur le chemin de ville. Seuls le départ et le premier arrêt sont enregistrés avant le diagnostic. Celui-ci montre la mascotte derrière le toit rose découpé. [Rapport rouge](../../../artifacts/020/astra/camera-captures/ville/review.json) et [diagnostic](../../../artifacts/020/astra/camera-captures/ville/failure-page-1.jpg). |

Dans les deux rapports, la capture impossible manque bien à la liste des étapes validées. L’erreur d’écriture interrompt la recette à cet arrêt.

## Un arrêt de marche réellement manqué dans la recette

J’ai fait renvoyer un chemin vide au premier appel de `NavGrid.path` du pilote Node. Tous les appels suivants utilisent la méthode d’origine. À 63 % de GPU, le parcours enregistre `02-ville-arret-manque` avec sa destination et « a path leads to the stop ». Il continue, atteint 5/6 arrêts en ville et 4/4 sur l’île, puis écrit la capture du téléphone. L’assertion finale sort à 1 sur les 5/6. Les onze captures produites correspondent aux étapes effectivement parcourues. Les quatre exécutions navigateur recensent zéro erreur JavaScript ou de rendu. [Rapport rouge de marche](../../../artifacts/020/astra/camera-captures/marche/review.json).

## Avis favorable

| Gravité | Constat |
| --- | --- |
| P1 | Aucun relevé. |
| P2 | La validation de l’arrivée sur le sable reste exercée. Aucun nouveau défaut relevé. |
| P3 | Le faux vert quand une capture obligatoire ne s’écrit pas est levé, sur la plage comme en ville. |

## Limites

Le premier lanceur Astra a terminé les types et les tests CPU puis s’est arrêté sur un tableau Bash vide, avant tout lancement navigateur. Les quatre parcours ci-dessus viennent du lanceur corrigé. Cadence et téléphone physique non mesurés dans cette relecture. Le 30/30 village est celui de Sol. La cause des anciennes dérives en mer demeure inconnue.
