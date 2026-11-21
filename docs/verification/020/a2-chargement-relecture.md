# A2 — chargement de la recette des onglets

Codex Sol, 18 novembre 2026. Branche `codex/020-a2-chargement` depuis `claude/019-collecte` à `ee278a1`. Recettes sur le serveur Portly 5274. Relecture attendue d’Astra.

## Correctif

`review-village-tabs.mjs` attend la validation de chaque navigation, puis l’état prêt de l’application (`#status[hidden]`). L’événement `load` pouvait encore dépendre d’une ressource secondaire après le démarrage du village. La recette attend toujours le statut avec le délai de 90 secondes. Le contexte partagé, les deux onglets simultanés et les vérifications sur le stockage, le départ, le conflit et le rechargement sont conservés. `loadingVisits` identifie la visite et distingue le délai de navigation du délai de démarrage.

## Diagnostic

- Sur la base d’intégration, la recette d’origine passe au premier essai à 56 % de GPU. Sept ouvertures instrumentées par paire réussissent. Avec deux scènes de charge, les mesures juste avant le deuxième onglet sont de 90, 94 et 95 %. La tentative de désactiver le focus émulé via CDP laisse les deux onglets visibles. Ces passes ne permettent pas d’isoler un effet du focus.
- Deux passages complets instrumentés avec les mêmes scènes de charge donnent deux rouges distincts. Dans le premier, `page.goto` attend `load` dans le premier onglet jusqu’au délai de 90 s, alors que le statut de l’application s’est masqué vers 16 s. Au moment du diagnostic, GPU à 97 % et charge à 360, la page ne répond plus dans les délais des sondes. Dans le deuxième, le dernier rechargement expire sur `#status[hidden]`, GPU à 98 %. L’adaptateur est obtenu en 4,35 s, le périphérique en 28 ms et le statut est masqué 54 s après la navigation. La capture au délai montre un village prêt. Deux erreurs `GPU is not defined` viennent de la sonde sur `about:blank` et sont conservées dans le rapport. Le job de charge a été arrêté après l’écriture des rapports pour libérer ses deux scènes.
- La ressource non critique d’une sonde locale (`node --import ./artifacts/020/a2-chargement/late-load.mjs scripts/review-village-tabs.mjs …`) reproduit le premier défaut sur la recette d’origine. L’image est retenue, le document reste `interactive`, le village est prêt et son animation avance. Le `goto` d’origine échoue après les 20 s du délai de navigation de cette sonde.

Après 90 s, les anciens rouges du 14 novembre affichaient encore « Préparation de la surface GPU… » ou « Compilation du matériau… », et ceux du 17 novembre « Initialisation WebGPU… ». Les deux nouveaux rouges ne reproduisent pas cet état. Les demandes d’adaptateur et de périphérique ont abouti dans les démarrages tracés. La cause des anciens rouges n’est pas établie et A2 reste ouvert sur ce point. Les journaux, captures et rapports sont sous `artifacts/020/a2-chargement/` et `artifacts/020/b3-review/`.

## Vérifications du correctif

- TypeScript racine et packages, puis `npm test` **114/114** (`tmp_bc0f219e`).
- Même ressource retenue après le changement, **recette complète verte** (`tmp_493d3df4`, GPU 17 % au départ). Les quatre visites atteignent `ready` avec `document.readyState === 'interactive'` et la ressource encore en attente. Le rapport retrouve deux onglets simultanés, l’avertissement « Modifié dans un autre onglet », le maintien des 123 pépites et le réglage réussi après rechargement. Les deux captures ont été regardées et aucune erreur JS ou de rendu n’est relevée.

- Premier passage `village-pages` après le correctif (`tmp_fc9847ef`) à 2/4. `village-tabs` passe à 80 % et `village-furnishing` à 4 %. `village-frost` échoue sur le lien de partage après un redémarrage automatique de 5274 par Portly. `village-herbarium` échoue après chargement sur une lecture de `split` côté recette. Le deuxième tour est interrompu au début pour qualifier C6. Les rapports du premier tour sont conservés dans `artifacts/020/a2-chargement/pages-1/`.

- La [sonde du chargement différé](a2-controle-chargement.mjs) se rejoue avec `node --import ./docs/verification/020/a2-controle-chargement.mjs scripts/review-village-tabs.mjs http://127.0.0.1:5274/ <dossier>`. Sur la reprise (`tmp_75b7cebf`, GPU 55 %), les quatre visites passent de nouveau pendant que le document reste `interactive`. Les deux captures montrent les 123 pépites avec le conflit, puis après rechargement sans conflit.
- La trace WebGPU du même job passe à 84 % de GPU. Sur quatre navigations, `requestAdapter` répond en 3 à 18 ms, `requestDevice` en 1 ms et le statut est masqué entre 1,16 et 1,33 s après navigation. Le relevé distingue aussi la préparation, la compilation et la file GPU. L’ancien blocage sur un statut WebGPU affiché ne se reproduit pas ici.
- Les deux replays isolés du premier tour sont verts dans ce job. `village-frost` atteint la coexistence des promenades et `village-herbarium` la pêche près du salon. Les rapports et les captures sont conservés sous `artifacts/020/a2-chargement/`. Zéro erreur JavaScript ou de rendu sur les quatre ciblées de reprise.

Trois tours `--set village-pages` sur la branche de correction (`tmp_76b16257`) donnent **12/12 au premier essai**, GPU du lanceur 56–83 %. Les onglets passent à 56, 69 et 65 %. Toutes les recettes de ces trois tours ont démarré GPU partagé. Aucun rapport ne relève d’erreur JS ou de rendu.

La recette instrumentée avec deux scènes Chrome de charge (`tmp_35d4d62c`) est verte à **98 % de GPU au lancement de la recette**. Les quatre visites obtiennent toutes leur périphérique et masquent le statut entre 2,51 et 6,86 s. L’adaptateur atteint 1,24 s au rechargement et la phase de compilation est visible dans la trace. Les deux scènes de charge sont ouvertes et fermées par le même job. Le blocage avec le statut WebGPU encore visible après 90 s reste ouvert.

**Passage complet `--set village`, 30/30 au premier essai** (`tmp_7e8ab79e`, GPU du lanceur 43–94 %, zéro erreur JavaScript ou de rendu). `village-tabs` passe en 25,4 s à 56 % de GPU. Les quatre visites atteignent `ready`, avec deux onglets simultanés et les réglages sauvegardés après rechargement.

**Critère GPU libre non mesuré.** Les six relevés inter-recettes de fin de qualification vont de 40 à 65 % (`tmp_0b8bb807`). Le témoin du chargement différé est passé ponctuellement à 17 %, mais il ne couvre qu’une des quatre recettes. La cause du blocage historique quand le statut WebGPU reste affiché demeure ouverte. Cadence non mesurée.

## URL à fragment dans la sonde, 19 novembre

Astra confirme le correctif de navigation dans `46ec177`. Ses deux pannes imposées vérifient que la recette distingue le refus de navigation du blocage de l’adaptateur WebGPU. Sa réserve P3 concerne la sonde d’image lente. Avec `/#sol`, l’ancien témoin se termine à 0 et les quatre statuts sont masqués sur des documents `complete`, sans demande d’image retenue (`tmp_569fa322`, GPU 71 %).

La sonde utilise l’URL de requête sans fragment et numérote les images des quatre visites. Chaque visite doit atteindre l’état prêt sur un document `interactive`, avec l’image incomplète et sa requête encore retenue. Un succès de la recette sans ces quatre preuves donne une sortie 1 de la sonde.

Types racine et packages et **114/114 CPU**, puis sonde verte avec et sans fragment à 1 % de GPU (`tmp_6817177b`). Le journal atteste `[1,2,3,4]` dans les deux cas. Les deux onglets et le rechargement sont exercés. Capture finale du parcours à fragment regardée, zéro erreur JS/rendu. Le témoin qui laisse passer les quatre documents sans image (`tmp_320e2c5c`, GPU 45 %) sort à 1 sur l’exigence de la sonde, avec 0 preuve sur 4. Les étapes de sauvegarde de la recette elle-même avaient abouti. Rapports et journaux sous `artifacts/020/a2-sonde/`.

Trois nouveaux tours multipages ont été lancés dans la fenêtre observée au début des ciblées (`tmp_b56f9847`). Les **12/12 recettes sont vertes**, mais les GPU effectivement relevés par le lanceur sont de 57 à 79 %. La fenêtre à 1 % des deux sondes ciblées ne s’est pas maintenue. Les trois tours du critère GPU libre restent non mesurés.

**30/30 recettes village au premier essai** après la correction de la sonde (`tmp_1dadf087`, GPU du lanceur 45–80 %), zéro erreur JavaScript ou de rendu. Les onglets passent en 22,6 s. Le démarrage WebGPU bloqué spontanément reste une question ouverte d’A2. Cadence non mesurée.

## Trois tours GPU libre vérifiés par Astra, 21 novembre

Le complément de relecture `7e531c6` qualifie les trois tours GPU libre sur `8127669`. Les douze recettes passent au premier essai, dans l’ordre onglets, givre, mobilier et herbier, avec deux relevés successifs sous 30 % avant chaque lancement. Le dernier relevé vaut 0 ou 1 % pour le lanceur, et les douze recettes rapportent 0 % avant Chrome. Astra a regardé les 99 captures, sans erreur JavaScript ou de rendu relevée dans les rapports. Cette mesure décrit le départ des recettes. Le blocage WebGPU spontané et sa cause demeurent ouverts. Cadence non mesurée.
