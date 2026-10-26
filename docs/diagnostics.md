# Diagnostics, comparaison et capture

Ces services TypeScript n'importent ni Three.js ni le moteur physique. Ils mesurent les données reçues d'un adaptateur réel ; `scripts/verify-services.ts` et `scripts/verify-comparison.ts` utilisent des adaptateurs contrôlés pour les tests. Ces tests ne constituent pas à eux seuls une qualification des performances du moteur.

## Instrumentation C00

`src/diagnostics/metrics.ts` fournit `DiagnosticsCollector`, `measureCPU`, `browserEnvironment` et `diagnosticsEnabled`. La collecte est activée quand le panneau Mesures est ouvert ou avec l’option URL `?diagnostics=1`. Hors de ces cas, le runtime ne conserve pas de frames de diagnostic, ne lance pas de requêtes de timestamp dédiées et ne sérialise pas le rapport dans un panneau masqué. La qualité Auto conserve uniquement ses fenêtres légères. Une comparaison possède son collecteur indépendant. Pendant la collecte, le canevas porte aussi `data-cpu-stages` (médiane et p95 par étape CPU, en JSON) et `data-gpu-frame` quand les requêtes de timestamp répondent ; `scripts/profile-village.mjs` les lit sans ouvrir le panneau.

```ts
const collector = new DiagnosticsCollector(browserEnvironment({ engine: "hybrid" }));
const cpuMs = {};
measureCPU(cpuMs, "physics", () => world.step());
collector.recordFrame({ timestampMs: rafTime, frameMs: rafTime - previousRafTime, cpuMs });
const downloadableJSON = collector.exportJSON();
```

`frameMs` est la durée entre callbacks d'animation. `measureCPU` mesure le travail synchrone et les soumissions sur le thread JavaScript. Ce n'est ni la durée GPU ni le temps d'une passe GPU. Les champs `gpuMs` et `gpuFrameMs` doivent uniquement recevoir les résultats de requêtes de timestamp matériel. Une mesure absente reste `null` avec un compteur `unavailable`.

Les étapes sont `commands`, `physics`, `field`, `meshing`, `transfers`, `transmission`, `caustics`, `composition`. Une étape monolithique ne doit pas être artificiellement répartie entre plusieurs noms. Les frames `phase: "preparation"` sont conservées et comptées, mais exclues des médianes/p95. Chaque statistique indique sa couverture. La collection conserve au plus 12 000 frames par défaut et annonce celles écartées. `peakAllocatedBufferBytes` compte uniquement les buffers détenus par l'application, jamais la mémoire GPU totale.

`GpuStageTimer` dans `src/graphics/gpu-timing.ts` utilise la fonction facultative `timestamp-query` si elle est activée sur le périphérique. Il échantillonne au plus une frame par seconde : `beginFrame(timestampMs)`, `beginPass(encoder, stage)` pour les passes, `resolve(encoder)` avant soumission puis `read()` après soumission. Les résultats matériels 64 bits sont soustraits avant conversion des [nanosecondes en millisecondes](https://developer.chrome.com/blog/new-in-webgpu-121?hl=en). Les navigateurs peuvent quantifier leur précision ; aucune promesse de précision nanoseconde n'est faite. `attachGpuSample` rattache les résultats au timestamp de leur frame d'origine sans ajouter de frame ni changer ses mesures CPU. Une requête non prise en charge, une erreur de lecture ou une frame déjà sortie de l'historique ne reçoit pas de valeur inventée. Un budget dépassant 16 passes laisse les étapes incomplètes à `null`.

`src/diagnostics/fixtures.ts` fournit des documents portables de positions, couleurs, caméra et lumière : blob, JELLY, OO, B8, dix lettres, lettres éloignées et GEL. `getSceneFixture` renvoie une copie. Les identifiants sont stables. `src/diagnostics/scenarios.ts` conserve les premières fixtures abstraites de tests ; elles ne sont pas des commandes applicatives et ne doivent pas être envoyées à JellyApp.

Pour la comparaison dans l'application, utiliser **`src/services/app-scenarios.ts`**, pas les anciennes fixtures de diagnostic. `COMPARISON_SCENARIOS` livre sept entrées publiques avec `id`, `label`, `description`, `minObjects` ; `createComparisonClip(document,id)` renvoie un clip `SceneDocument` de 30 s. Appeler cette fabrique avant toute destruction ou remplacement du moteur : scénario inconnu, objet requis absent, plus de trois objets ou position initiale hors domaine sont refusés. Les ancres ciblent les identifiants et points locaux ; les cibles de manipulation suivent le placement du document et sont bornées au domaine.

| ID | Déroulé pendant les 30 s de mesure |
|---|---|
| fall | Attraper à1 s, lever jusqu'à4 s, maintenir, relâcher à5,5 s puis observer la chute. La chauffe préalable ne consomme donc pas la chute mesurée. |
| compress | Attraper à1 s, descendre la prise vers le sol jusqu'à8 s, maintenir jusqu'à11 s, relâcher à11,5 s. |
| stretch | Attraper à1 s, étirer vers le haut jusqu'à8 s, maintenir jusqu'à11 s, relâcher à11,5 s. |
| approach | Rapprocher la deuxième lettre de la première jusqu'à6 s, relâcher à6,5 s. |
| contact | Même rapprochement, maintien de la cible pendant10 s, relâchement à16,5 s. |
| separate | Rapprochement jusqu'à6 s, maintien jusqu'à10 s, écartement jusqu'à16 s, relâchement à18,5 s. |
| light | `setPaused:true` à0, trois commandes `setLight` à1/10/20 s, `setPaused:false` à30 s. |

Les commandes de lumière passent par le contrat JellyApp et la même lumière que les réglages utilisateur. Le runtime doit respecter `setPaused` dans l'adaptateur de lecture : une commande appliquée à une façade temporaire ne suffit pas à interrompre un appel direct à `host.step`. Les trajectoires demandées restent communes aux moteurs ; les contacts réellement obtenus dépendent de leur simulation, sans promesse de trajectoires physiques identiques.

## Qualité C06

`AdaptiveQualityController` expose `getSettings`, `setMode`, `observe` et `resetMeasurements`. Les seules sorties sont `pixelBudget` et `causticSize` : aucune propriété physique, moteur ou particulaire n'existe dans ce contrat.

| Profil | Pixels | Caustiques |
|---|---:|---:|
| eco | 1 000 000 | 256² |
| balanced | 2 000 000 | 512² |
| high | 4 000 000 | 1024² |

Auto commence à 2 Mpx/512². Deux fenêtres de 3 s dont le p95 dépasse 22 ms réduisent d'abord les caustiques à 256², puis la résolution à 1 Mpx. La reprise nécessite cinq fenêtres sous 17,5 ms ; les changements sont espacés d'au moins 6 s. `observe(..., {benchmark:true})`, `{preparation:true}` ou `{hidden:true}` vident les mesures sans modifier le profil. Les profils manuels ne s'adaptent jamais. Une interruption de plus de 10 s ne devient pas un signal de surcharge. Le runtime réinitialise aussi les mesures au retour d'un onglet masqué. `renderPixelRatio` calcule le DPR autorisé par le budget.

## Comparaison C08

`runComparison({scene, environment, createEngine, signal, onProgress})` utilise par défaut 1280×720, DPR 1, 2 Mpx/512², 5 s de chauffe puis 30 s mesurées. L'ordre est H/V, V/H, H/V. Toute surcharge reste mesurée ; aucune adaptation n'est permise.

L'adaptateur `BenchmarkEngine<Scene>` fournit :

- `prepare(context)` : validation, allocation et compilation ; reçoit une copie indépendante du document, le moteur, les paramètres fixes et le signal d'annulation.
- `nextFrame({phase, elapsedMs, signal})` : attend un vrai callback d'animation et renvoie ses mesures ; exécute les intentions du scénario depuis le temps de mesure fourni. Le temps de chauffe et celui du scénario sont séparés. Si un écart de callback oblige à arrêter avant toute nouvelle simulation ou rendu, renvoyer `{timestampMs, frameMs, haltError}` avec les ressources connues et sans temps CPU/GPU inventés. Le service conserve cette frame et sa durée avant d'arrêter le passage ; une interruption n'efface donc pas son pire écart du rapport. Une frame d'arrêt pendant la chauffe reste classée préparation et ne devient pas un échantillon stabilisé.
- `capture(signal)` facultatif : PNG réel après la dernière frame, pour éviter de compter l'export dans la performance. Le rapport distingue l'instant cible et celui effectivement atteint à la frontière de frame.
- `setGpuSampleListener(listener)` facultatif : branche le collecteur propre à ce passage sur les requêtes matérielles. Chaque message contient `{timestampMs, gpuMs, gpuFrameMs?}`. Un petit tampon borné gère une requête résolue avant la livraison de sa frame ; aucune frame n'est créée pour une mesure orpheline.
- `flushGpuSamples()` facultatif : attend les lectures déjà soumises après la fin de la mesure et avant la capture. Cette attente ne produit pas de sample de frame. Le listener est retiré dans le nettoyage, y compris après échec ou annulation.
- `dispose()` : libère tous les états, même si la préparation, une frame ou la capture échoue.

La fabrique doit renvoyer un adaptateur sans ressources actives et effectuer les allocations dans `prepare`, afin que le service puisse nettoyer toute préparation incomplète. Les opérations asynchrones doivent honorer le signal ; le service attend leur terminaison avant de disposer, sans lancer un second moteur en concurrence. L'application verrouille le lancement d'une seconde comparaison et restaure ensuite la scène interactive. La fonction retourne `complete`, `cancelled` ou `error`, avec les mesures partielles, même après échec. Un échec de destruction interrompt les moteurs suivants et reste une erreur.

### Orchestration avec Effect 4

`comparison.ts` utilise `effect` 4.0.6 en interne et conserve sa signature `Promise<ComparisonReport<Scene>>`. `Effect.acquireUseRelease` encadre chaque moteur, depuis sa création jusqu'à sa destruction. Les échecs portent un tag et une étape (`prepare`, `measurement`, `dispose`, etc.) ; un échec de destruction est identifié par cette étape plutôt que par le texte de son message. Les causes du travail et de sa destruction sont conservées ensemble. Même une valeur lancée comme `undefined`, `null` ou `0` constitue une erreur.

Le signal public interrompt le programme Effect. Chaque opération native en cours est protégée jusqu'à la résolution de sa Promise : les adaptateurs reçoivent toujours le signal et peuvent terminer rapidement, mais aucune ressource n'est détruite pendant qu'une préparation, une frame, une lecture GPU ou une capture l'utilise. Le nettoyage attend aussi `dispose()` avant de détacher le listener. Un observateur de progression qui échoue ne peut pas court-circuiter ces étapes.

La boucle de frames garde son implémentation `async` : Effect orchestre les phases et la durée de vie du moteur. Le runtime charge ce service par `import()` au lancement d'une comparaison. Mesure du build par rapport à `8428b8d`, avec le même `gzipSync` :

| Module | Avant | Après |
| --- | ---: | ---: |
| Entrée principale, brut / gzip | 540 294 / 185 653 octets | 540 294 / 185 653 octets |
| Comparaison, brut / gzip | 3 218 / 1 590 octets | 30 106 / 10 772 octets |

Le module différé gagne 9 182 octets gzip ; la somme des chunks gagne 9 171 octets gzip, les autres différences provenant des références aux noms de fichiers. Ces valeurs décrivent le poids du code, pas un gain de performance GPU.

Les overrides du protocole sont destinés aux tests ou à une comparaison personnalisée nommée ; leurs valeurs exactes figurent toujours dans le rapport. Les mesures CPU ne sont jamais transformées en mesures GPU. Une capture manquante reste `null`. Les moteurs ne reçoivent jamais des documents déjà mutés par le passage précédent.

## Enregistrement et capture C10

`GestureRecorder(scene, sampleHz=60)` copie le document portable puis accepte `record(intent, elapsedMs)`. Les intentions sont :

- `grab-start` : identifiant string, ancre `localPoint` relative à l'objet et cible `target` en coordonnées monde ;
- `grab-move` : identifiant et cible monde ;
- `grab-end` : identifiant ;
- `walk` : identifiant, direction horizontale unitaire `x`/`z` (ou `0,0` à l’arrêt) ;
- `jump` : identifiant, un saut par pression ;
- `bounce` : identifiant, un rebond discret (Faire rebondir / Espace hors Explorer) ;
- `command` : commande JSON que l'adaptateur valide et traduit.

Les mouvements de prise sont regroupés par tranche de 1/60 s ; le dernier déplacement est toujours conservé avant relâchement. La marche n’est enregistrée que lorsqu’elle change, plus un `0,0` au relâchement. Les débuts/fins et commandes restent exacts. Les temps sont monotones. Une seule prise est enregistrée à la fois. `walk`, `jump` et `bounce` ne participent pas à l’appariement des prises. `finish(durationMs)` ferme une prise encore active. Limites : 120 s, 50 000 événements, fichier d'environ 32 Mo. `serializeClip`/`parseClip` valident le format `jelly-clip` version 1, les gestes appariés et les données JSON ; le validateur du document applicatif est passé à `parseClip` pour les scènes importées.

`ReplayClock(clip, {apply, step}, stepHz=240).advanceTo(timeMs, signal)` avance vers un temps explicite, découpe le calcul aux frontières des événements et interpole les cibles entre déplacements enregistrés. `step` reçoit des secondes, sans sommeil ni rattrapage de temps réel. L'application doit préparer le document initial avant de créer l'horloge. Un retour arrière nécessite une nouvelle préparation et une relecture. Les commandes passent à travers la même validation qu'en interaction. L'état `complete` ne vaut vrai qu'après livraison du dernier événement.

`FrameSequenceExporter` interdit deux exports concurrents sur la même instance. `export({clip,width,height,fps,createEngine,sink,signal,onProgress})` prépare une scène dédiée, avance à chaque instant de capture, attend chaque PNG puis son écriture. Le nombre d'images inclut t=0 et l'état final exact ; pour une durée non divisible par le FPS, le dernier intervalle est plus court et chaque image porte son timestamp. Aucune image n'est supprimée pour accélérer l'export.

L'adaptateur possède `prepare`, `apply`, `step`, `capture` et `dispose`. La capture vérifie les limites GPU avant d'allouer, renvoie un Blob PNG et conserve le cadrage/matériau de la scène. Le sink écrit chaque frame immédiatement, finalise un manifeste ou nettoie les sorties partielles avec `abort`. Le moteur est disposé avant la finalisation du sink. Le mode interactif reste intact ou est restauré par `dispose` si un renderer est emprunté. La progression est le nombre réel d'images écrites.

Le format est une séquence PNG. Aucun codec vidéo, export transparent ou garantie de boucle parfaite n'est inventé. `loop` vaut explicitement `false`. La reproductibilité concerne les documents, intentions et temps de simulation, sans identité bit à bit promise entre GPU.

## Vérification

```sh
job_id="$(portly temp 'npm run test:comparison && npm run typecheck' --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
portly wait "$job_id"
```

Les tests vérifient médiane/p95, couverture et absence GPU, ring buffer, scène isolée par passage, qualité fixe et hystérésis, alternance, destruction après annulation/préparation/capture, gestes appariés et coalescés, temps simulé exact, frame finale, annulation et nettoyage d'export. Ce sont des tests de service avec adaptateurs contrôlés ; la qualification navigateur et matérielle est distincte.

`scripts/verify-comparison.ts` ajoute 43 assertions : annulation pendant une opération en attente, destruction asynchrone, erreurs d'observateurs et de listeners, priorité des erreurs de destruction et valeurs d'échec falsy. Ce test est aussi inclus dans `npm run check`. La recette `scripts/review-comparison-effect.mjs` contrôle le chargement différé, puis annule une mesure hybride et une mesure volumétrique dans Chrome, avec restauration de la scène entre les deux.

Validation du 23 octobre 2026 : `npm run check` réussi via Portly `tmp_4eddd973`, audit npm sans vulnérabilité, recette Chrome sur le build de production réussie via `tmp_5b435a35` sans erreur JavaScript. Le passage hybride complet a produit 1 799 frames mesurées et sa capture PNG ; les deux annulations ont rendu la scène hybride et ses 77 676 080 octets de buffers applicatifs. Rapports et captures de cette session : `/private/tmp/jelly-effect-20261023/comparison/`.
