# A2 · Chargement des onglets · Relecture Astra

**Avis favorable au changement de navigation. A2 reste ouvert pour le blocage historique du démarrage WebGPU.** Le village peut être prêt alors qu’une image retarde encore l’événement `load`. La recette corrigée entre dans le village et vérifie la sauvegarde dans cette situation. Les quatre recettes multipages passent trois fois de suite sur GPU partagé.

Branche relue `codex/020-a2-chargement` à `81f0626`, lot `02e5cb2` depuis `ee278a1`. La modification de `review-village-tabs.mjs` s’applique aux quatre entrées dans le village. Le contexte de stockage commun, la coexistence de deux onglets, la tentative d’écriture périmée et la reprise après rechargement restent exercés. Le reste du diff ajoute la sonde de l’image lente, la [note de Sol](a2-chargement-relecture.md) et la ligne d’état.

## Recettes multipages

Types racine et packages verts, **114/114 tests CPU**. Chaque colonne indique le GPU du lanceur, au départ de la recette sur le serveur Astra 5275. Tous les passages du tableau sont verts au premier essai.

| Tour | Onglets | Givre | Mobilier | Herbier |
| --- | ---: | ---: | ---: | ---: |
| [1](../../../artifacts/020/astra/a2-chargement/tour-1/results.json) | 81 % | 91 % | 82 % | 47 % |
| [2](../../../artifacts/020/astra/a2-chargement/tour-2/results.json) | 82 % | 90 % | 82 % | 51 % |
| [3](../../../artifacts/020/astra/a2-chargement/tour-3/results.json) | 76 % | 89 % | 84 % | 45 % |

Les 12 rapports enfants relèvent 40 à 83 % de GPU et aucune erreur JavaScript ou de rendu. J’ai regardé les 33 captures de chaque tour. On y voit le courrier du givre et de l’herbier aux deux largeurs, le banc posé puis retrouvé dans un contexte neuf et la pêche près du salon. Sur les captures natives des onglets, l’avertissement « Modifié dans un autre onglet » est présent avant rechargement. Il disparaît ensuite, avec les 123 pépites toujours affichées. Le stockage passe de 0,05 à 0,12 pour l’ambiance. L’écriture de l’onglet en retard laisse le réglage « Moins de réflexes » à faux, puis le réglage passe à vrai après rechargement. [Conflit](../../../artifacts/020/astra/a2-chargement/sonde/01-onglet-en-retard.jpg) et [reprise](../../../artifacts/020/astra/a2-chargement/sonde/02-apres-rechargement.jpg).

## Témoins de navigation

Avec le code original de `ee278a1` et la sonde de Sol, le premier `goto` échoue en attendant `load` au délai expérimental de 20 s. Un observateur indépendant a vu le document `interactive`, le statut masqué et l’image présente, encore incomplète. La capture d’échec montre déjà le village et les 123 pépites. [Rapport rouge](../../../artifacts/020/astra/a2-chargement/temoin-ancien/review.json), [observation](../../../artifacts/020/astra/a2-chargement/temoin-ancien/observations-astra.json) et [capture](../../../artifacts/020/astra/a2-chargement/temoin-ancien/failure-page-1.jpg).

Sous la même URL et avec la même image retenue, la version livrée passe deux fois, GPU à 78 et 77 %. Les quatre visites atteignent `ready`. L’observateur confirme quatre demandes d’image et, à chaque entrée dans le village, un document `interactive` dont l’image est encore incomplète. [Rapport ordinaire de la sonde](../../../artifacts/020/astra/a2-chargement/sonde/review.json) et [quatre observations indépendantes](../../../artifacts/020/astra/a2-chargement/temoin-image/observations-astra.json).

Deux pannes imposées séparément au deuxième onglet vérifient le diagnostic. En refusant la requête du document, Chrome renvoie `net::ERR_FAILED` et la visite `idle` reste au stade `navigation`. En laissant la demande d’adaptateur WebGPU en attente dans ce seul onglet, la visite reste au stade `startup`. Le vrai délai de 90 s expire, le document est `complete` et la capture affiche « Initialisation WebGPU… ». Ce second témoin vérifie que la recette signale encore ce symptôme. L’ancienne panne spontanée conserve une cause inconnue. [Échec de navigation](../../../artifacts/020/astra/a2-chargement/temoin-navigation/review.json), [échec de démarrage](../../../artifacts/020/astra/a2-chargement/temoin-adaptateur/review.json) et [capture au délai](../../../artifacts/020/astra/a2-chargement/temoin-adaptateur/loading-timeout.jpg).

## Défauts classés

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | Aucun défaut nouveau dans le passage de `load` à `commit`. Le blocage historique sur un statut WebGPU affiché reste ouvert au titre d’A2. |
| P3 | **La sonde d’image lente peut passer sans avoir retenu d’image.** Avec l’URL valide `http://127.0.0.1:5275/#astra`, Playwright reçoit la requête du document sans le fragment. La route de la sonde, enregistrée avec l’URL entière, laisse alors passer le document sans y insérer l’image. La recette sort à 0. Au moment où chaque village devient prêt, l’observateur relève quatre documents `complete`, zéro image injectée et zéro requête d’image. Normaliser l’URL de la route et faire échouer la sonde si la ressource attendue n’est pas effectivement retenue pour chacune des quatre visites. |

Le même témoin avec fragment passe également sur la recette originale de `ee278a1`, qui attend toujours `load`. L’URL sans fragment du mode d’emploi de Sol reproduit correctement le rouge avant et le vert après. [Quatre visites sans image](../../../artifacts/020/astra/a2-chargement/temoin-fragment/observations-astra.json), [rapport du correctif](../../../artifacts/020/astra/a2-chargement/temoin-fragment/review.json) et [faux vert sur la recette originale](../../../artifacts/020/astra/a2-chargement/temoin-ancien-fragment/review.json).

## Limites

Les trois tours GPU libre du critère de sortie sont **non mesurés**, tout comme la cadence. Le premier tour à 2/4 dans la note de Sol conserve ses deux échecs d’origine. Ses 30/30 village correspondent à sa campagne. Astra a rejoué les quatre recettes ciblées. La cause des anciens écrans bloqués sur la préparation, la compilation ou l’initialisation WebGPU demeure indéterminée. L’invite « Ramasser », le build de distribution et un essai sur appareil physique restent hors de cette passe.
