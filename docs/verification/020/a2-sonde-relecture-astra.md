# A2 · L’image lente aux quatre visites · Relecture Astra

**Avis favorable au correctif de la sonde.** Sur `codex/020-a2-chargement` à `8127669`, une URL à fragment exerce bien les quatre chargements. Servir aussitôt une seule des quatre images suffit à faire échouer la sonde. Le blocage WebGPU historique d’A2 reste ouvert.

Depuis `81f0626`, le diff touche la sonde dans `docs/verification/020/a2-controle-chargement.mjs`, la [note de Sol](a2-chargement-relecture.md) et l’état du plan. La révision `bf20f8c` retire le fragment de l’URL recherchée sur le réseau, conserve la requête et numérote chaque document et son image. À l’instant où le village masque son statut, le document doit être `interactive`, son image incomplète et sa requête encore retenue. Le contrôle à la fermeture porte sur quatre visites distinctes.

| Gravité | Constat sur la sonde |
| --- | --- |
| P1 | Aucun relevé. |
| P2 | Aucun relevé. |
| P3 | Le faux vert avec fragment signalé dans `46ec177` est levé. Aucun nouveau défaut relevé. |

## Témoins sur le serveur Astra 5275

Le témoin Astra écoute les demandes réseau et lit directement l’état du document et de l’image au masquage du statut. Il ne dépend pas du compteur de la sonde de Sol. Sur l’ancienne sonde, la recette pouvait finir à 0 avec `/#astra` après quatre chargements complets, sans demande d’image. [Observations sur la version antérieure](../../../artifacts/020/astra/a2-chargement/temoin-fragment/observations-astra.json).

| Configuration | GPU au départ | Résultat |
| --- | ---: | --- |
| Racine seule | 57 % | Code 0. Quatre demandes et quatre images encore incomplètes, sur des documents interactifs. [Observations](../../../artifacts/020/astra/a2-sonde/normal/observations-astra.json). |
| `/#astra` | 77 % | Code 0. Même résultat aux visites 1 à 4, y compris au rechargement de l’onglet en retard. [Observations](../../../artifacts/020/astra/a2-sonde/fragment/observations-astra.json). |
| `/?vue=village&entree=2#astra` | 30 % | Code 0. Les deux paramètres et le fragment sont présents dans les quatre pages. Quatre images en attente. [Observations](../../../artifacts/020/astra/a2-sonde/requete-fragment/observations-astra.json). |
| `/#astra`, troisième image servie immédiatement | 84 % | **Code 1 attendu.** Les quatre visites et les vérifications de sauvegarde aboutissent. Au troisième chargement, l’image et le document sont complets. La sonde compte les visites 1, 2 et 4, puis signale 3/4. [Journal de la sonde](../../../artifacts/020/astra/a2-sonde/visite-libre/recipe.log) et [observations](../../../artifacts/020/astra/a2-sonde/visite-libre/observations-astra.json). |
| `/#astra`, recette des onglets d’avant le correctif de navigation | 84 % | **Code 1 attendu.** Le premier `goto` expire au délai de 20 s en attendant `load`. Le village est déjà visible avec ses 123 pépites. Le statut est masqué, le document interactif, l’image incomplète. [Échec](../../../artifacts/020/astra/a2-sonde/ancien-fragment/review.json) et [capture au délai](../../../artifacts/020/astra/a2-sonde/ancien-fragment/failure-page-1.jpg). |

La recette ancienne est le blob Git `1e6b5ab` de `ee278a1`, chargé dans le processus de test. Les trois parcours verts gardent deux onglets simultanés. Sur les captures à fragment, le bandeau « Modifié dans un autre onglet » et sa consigne sont visibles avec les 123 pépites. Après rechargement, le bandeau disparaît, le panneau indique « Ambiance : présent » et la nouvelle écriture de sauvegarde aboutit. Les deux captures restent normales dans le témoin à 3/4. Pour ce témoin, le rapport JSON décrit le parcours fonctionnel. Le verdict de la sonde figure dans le journal et le code de sortie. [Conflit](../../../artifacts/020/astra/a2-sonde/fragment/01-onglet-en-retard.jpg), [rechargement](../../../artifacts/020/astra/a2-sonde/fragment/02-apres-rechargement.jpg) et [état sauvegardé](../../../artifacts/020/astra/a2-sonde/fragment/review.json).

## Trois tours multipages

Les deux projets TypeScript compilent et **114/114 tests CPU passent**. Les quatre recettes de `village-pages` passent au premier essai dans chacun des trois tours, soit **12/12**. Le tableau donne le GPU du lanceur au départ de chaque recette. Les douze rapports enfants ne relèvent aucune erreur JavaScript ou de rendu.

| Tour | Onglets | Givre | Mobilier | Herbier |
| --- | ---: | ---: | ---: | ---: |
| [1](../../../artifacts/020/astra/a2-sonde/tour-1/results.json) | 78 % | 87 % | 77 % | 78 % |
| [2](../../../artifacts/020/astra/a2-sonde/tour-2/results.json) | 19 % | 73 % | 72 % | 71 % |
| [3](../../../artifacts/020/astra/a2-sonde/tour-3/results.json) | 73 % | 85 % | 76 % | 79 % |

J’ai regardé les 33 captures de chaque tour. On retrouve le courrier du givre et celui de l’herbier aux largeurs 320 et 390, le banc dans le contexte neuf et la pêche près du salon. Les deux vues des onglets montrent successivement le conflit et sa résolution.

## Limites

**Les trois tours GPU libre restent non mesurés.** Au deuxième tour, le lanceur voit 19 % avant les onglets, puis la recette elle-même relève 69 %. Le mobilier voit 0 % dans le processus enfant après 72 % dans le lanceur. Aucun tour complet ne satisfait le seuil de 30 % sur les quatre recettes. Cadence non mesurée.

Le témoin à 20 s reproduit l’attente réseau sur un village déjà affiché. La cause du blocage spontané avec le statut « Initialisation WebGPU… » encore visible au délai de 90 s demeure inconnue. La campagne village à 30/30 est celle de Sol. Le rejeu Astra couvre les quatre recettes multipages et les témoins ci-dessus.
