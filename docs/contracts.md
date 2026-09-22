# Contrat JellyApp v1 — fondations livrées

Ce document décrit le code disponible dans `src/app/index.ts`. Il ne constitue pas une promesse de disponibilité de tous les moteurs. Lire `app.getCapabilities()` avant de présenter une fonction : le runtime reste l’autorité sur ce qu’il applique réellement.

## Responsabilités et création

`SceneDocument` contient la composition et les réglages de départ. `SimulationState` contient pause, temps, statut et erreur. `presentation` contient sélection, panneau et transaction. Les frames physiques ne réécrivent pas le document. Aucune structure Three.js, aucun corps physique et aucun buffer GPU n’appartient au contrat public.

```ts
import { createJellyApp, createDefaultDocument } from "../app/index.ts";
import type { JellyRuntimeAdapter } from "../app/index.ts";

const document = createDefaultDocument();
// L’adaptateur initialise le runtime avec ce même document avant cette création.
const app = createJellyApp(adapter satisfies JellyRuntimeAdapter, document);
const unsubscribe = app.subscribe(renderControls);
await app.dispatch({ type: "addText", text: "JELLY" });
// À la destruction du panneau :
unsubscribe();
```

Pour développer l’interface sans renderer :

```ts
import { createMockApp } from "../app/index.ts";
const { app } = createMockApp();
```

Le faux moteur manipule des données. Il refuse les images, les comparaisons et les animations. Ne jamais présenter une capture issue de ce moteur comme un rendu réel. `MockJellyRuntime` peut annoncer plusieurs moteurs uniquement dans des tests de transitions ; il n’implémente aucune physique volumétrique.

## Lecture et abonnements

- `getState()` renvoie un instantané profondément gelé. Ne pas modifier ses tableaux ou objets.
- `subscribe(listener)` appelle immédiatement le listener, puis sur changement significatif. Il renvoie la fonction de désabonnement.
- Un listener défectueux n’interrompt pas les autres abonnés.
- `reportSimulation(patch)` est réservé à l’intégration runtime. Publier le temps à cadence faible, pas à chaque frame. Ne pas créer un état UI parallèle pour les paramètres.
- `revision` augmente sur les changements du document et les restaurations. Une révision de rendu invalide également les travaux GPU dépassés côté runtime.

## Résultats et capacités

`dispatch` résout un `CommandResult` :

```ts
{ ok: true, data?: unknown }
{ ok: false, code, message, details?: unknown }
```

| Code | Réaction attendue |
| --- | --- |
| `invalid-value` | Afficher le message près du champ ; conserver la scène. |
| `unavailable` | Désactiver le contrôle ou proposer une fonction réellement disponible. |
| `limit-reached` | Afficher la limite ; ne supprimer aucun objet automatiquement. |
| `restart-required` | Expliquer le redémarrage, puis renvoyer la commande avec `restart: true` après action explicite. |
| `recoverable-error` | Afficher l’erreur ; permettre une nouvelle tentative appropriée. |
| `busy` | Attendre la fin du geste/opération ou proposer son annulation. |

Le service valide les données avant d’appeler l’adaptateur. En cas de modification partielle suivie d’échec, il restaure le checkpoint. Les commandes inconnues ne retournent jamais une fausse réussite.

`EngineCapabilities` fournit `availableEngines`, `maxObjects`, `commands`, `parameterIds`, `history` et `physicalCheckpoints`. Un paramètre du registre peut décrire une cible future tout en restant indisponible dans le runtime courant. Tester **à la fois** la compatibilité du registre et la présence dans `parameterIds`.

## Commandes du document

| Commande | Entrées | Comportement |
| --- | --- | --- |
| `addText` | `text: string` | Normalisation NFC et capitales, répétitions et espaces conservés. Résultat `{ids, normalizedText}`. Aucune temporisation de déduplication. |
| `applyText` | `text: string` | Remplace les lettres du texte, conserve les blobs, reconstruit le placement, sélectionne les nouvelles lettres, met en pause. Une seule entrée d’historique. |
| `addBlob` | `mascot?`, `prop?` | Ajoute une goutte, une mascotte (`mascot: true`) ou un obstacle (`prop: "block"` / `"ramp"`). |
| `select` | `ids: string[]` | Sélection persistante simple ou multiple ; `[]` désélectionne. Un ID inconnu refuse toute la sélection. |
| `deleteSelection` | aucune | Supprime toute la sélection ; sans sélection, la dernière lettre non blob. Une commande = une suppression. |
| `duplicateSelection` | aucune | Copie les objets avec nouveaux IDs et léger décalage x/z ; sélectionne les copies. |
| `setColor` | `flavor` | Couleur des objets sélectionnés ; sans sélection, couleur des prochains objets. |
| `applyRecipe` | `recipeId`, `restart?` | Recette des objets sélectionnés ; sans sélection, recette des prochains objets. En laboratoire, `restart: true` est requis pour reconstruire la simulation avec sa loi de matière. |
| `setParameter` | `id`, `value`, `restart?` | Paramètre de la sélection ou des prochains objets. Les paramètres géométriques sélectionnés nécessitent `restart: true` et mettent en pause. |
| `setFusionMode` | `mode: off/contact/slow` | Mode global de contact/fusion. |
| `setQuality` | `quality: auto/eco/balanced/high` | Qualité de rendu ; aucune modification des paramètres physiques. |
| `setEngine` | `engine`, `restart?` | `restart: true` nécessaire pour changer de moteur ; limite vérifiée avant mutation. L’adaptateur repart du document. |
| `setLabProfile` | `profile`, `restart?` | light/standard/extended ; nécessite un redémarrage en volumétrique. |
| `setLight` | `value` partiel | azimut [-180,180], élévation [5,89], intensité [0,5]. Un preset applique ses valeurs ; une modification manuelle sans preset devient custom. |
| `setFloor` | `floor: plain/ceramic/wood` | Sol global. |
| `setCamera` | `position`, `target` | Deux vecteurs 3D distincts. |
| `moveObjects` | `positions: {id,position}[]` | Change les positions de référence explicitement ; aucun ID dupliqué ou inconnu. |
| `alignSelection` | `axis: x/y/z` | Centre moyen des objets sélectionnés sur cet axe ; au moins deux objets ; met en pause. |
| `recenter` | aucune | Recentre la sélection, ou toute la scène, en x/z ; met en pause. |
| `renameScene` | `name` | Nom de 1 à 120 caractères, sans modifier le runtime. |
| `reset` | aucune | Restaure le document initial de cette session/import. Annulable dans le moteur hybride. |
| `loadScene` | `scene: unknown` | Accepte un JSON texte ou un document ; validation complète, limites moteur, puis application atomique et pause. |
| `exportScene` | aucune | Retourne le JSON du document dans `data`. N’enregistre pas les vitesses physiques courantes. |

Les objets `prop: "block"` / `"ramp"` sont des obstacles du décor : collision solide et mesh opaque, sans gelée ni fusion. Ils sont persistés dans `objects` comme les gouttes. L’aide les nomme. Le tactile d’édition passe par les événements pointeur (souris ou doigt) ; le tactile d’Explorer n’est pas un contrat. Le focus d’un bouton du chrome ne vole pas ZQSD. Une erreur `recoverable-error` conserve la scène. Le packaging visé est le dossier statique `dist/` (URLs relatives) ; ce contrat n’annonce aucune publication. Le mode Explorer est une interaction runtime (locomotion + suivi de caméra) regroupée dans une seule transaction « Explorer » ; il n’ajoute pas de commande de document par frame. ZQSD, les flèches et Espace restent la locomotion même si un bouton du chrome a le focus ; un champ de saisie les conserve. La marche et le saut peuvent être enregistrés comme intentions `walk` / `jump` d’un clip, hors JSON de scène. « Faire rebondir » s’enregistre comme `bounce`, hors appariement des prises. Une mascotte peut marcher à travers les lettres et les gouttes et fusionner avec elles ; deux mascottes ne fusionnent pas. Un appui vertical (saut, perch) ne déclenche pas la fusion. Un fichier v1 sans `fusionMode`, `floor`, `quality` ou `labProfile` est lu avec contact, bois, auto et léger. Les expressions du visage et les bulles internes suivent l’horloge de simulation : elles ne font pas partie du JSON.

Le registre de glyphes existant détermine les caractères pris en charge. Un caractère inconnu refuse l’intégralité de l’insertion et fournit `details.unsupported` et le texte normalisé. Ne pas supprimer silencieusement les caractères refusés ; le champ doit permettre leur correction.

Les IDs `jelly-N` sont indépendants des IDs numériques des corps. L’intégration garde une table de correspondance. Le service maintient un compteur croissant pour éviter une réutilisation d’ID après annulation.

## Paramètres et recettes

Les définitions complètes sont dans `getParameterDefinitions()` ; les constantes de recette sont dans `RECIPES`. L’UI les lit, elle ne duplique pas ces valeurs.

| Paramètre | Bornes | Pas | Défaut | Application |
| --- | --- | --- | --- | --- |
| softness | 0–1 | 0,01 | 0,60 | immédiate |
| adhesion | 0–1 | 0,01 | 0,55 | immédiate, hybride |
| melt | 0–1 | 0,01 | 0,35 | immédiate |
| preserveLetters | 0–1 | 0,01 | 0,80 | immédiate, hybride |
| size | 0,25–3 × | 0,05 | 1 | reconstruction |
| spacing | 0–0,08 m | 0,001 | 0,022 | prochain placement/reconstruction |
| thickness | 0,3–3 × | 0,05 | 1 | reconstruction |
| roundness | 0,2–2 × | 0,05 | 1 | reconstruction |

`bonbon`, `jelly`, `slime`, `syrup` ont des descriptions et paramètres dans `RECIPES`. Modifier un paramètre de matière place `recipeId` à `custom`. Modifier une couleur ou la géométrie ne remplace pas la recette. Changer de recette ne change ni les couleurs, ni la caméra, ni la géométrie.

`QUALITY_PROFILES` et `LAB_PROFILES` sont des budgets de départ. Leur présence ne prouve ni l’allocation effective de ces budgets, ni les performances cibles. Les mesures réelles appartiennent au diagnostic runtime.

## Transactions, historique et physique

```ts
const transaction = app.beginTransaction("Modifier la souplesse");
await app.dispatch({ type: "setParameter", id: "softness", value: 0.7 });
await app.dispatch({ type: "setParameter", id: "softness", value: 0.8 });
await app.commitTransaction(transaction);
// En cas de pointercancel/Escape : await app.cancelTransaction(transaction)
```

- `beginTransaction` est synchrone. Il exige qu’aucune commande ou transaction ne soit en cours. Attraper un objet seulement après résolution de la sélection préalable.
- `whenIdle()` se résout lorsqu’aucune commande, transaction ou opération longue n’est plus en cours. Un geste peut conserver le pointeur et n’ouvrir la transaction qu’ensuite ; si le pointeur est relâché avant l’admission, aucune transaction ne reste ouverte. L’admission est liée à la génération du pointeur : un second clic sur le même objet n’autorise pas une attente périmée à ouvrir une transaction. Si une commande s’intercale après `whenIdle()`, l’admission réessaie ; la protection n’est pas contournée : `beginTransaction` refuse toujours un état occupé.
- Les appels `dispatch` sont sérialisés. `commitTransaction` attend les prévisualisations déjà envoyées ; les commandes ultérieures sont refusées pendant sa fermeture.
- Une transaction capture document, sélection, état de simulation et checkpoint physique. Elle peut enregistrer un déplacement physique même si le document n’a pas changé.
- Le checkpoint doit être détaché et complet : corps, vitesses, déformations, cages, liens, cooldowns, curseur, temps, état de pause et ressources logiques nécessaires. Aucun buffer GPU vivant ne doit être stocké directement dans l’historique.
- Une transaction annulée restaure son point de départ. Une transaction validée devient une seule entrée. L’historique conserve au maximum 60 entrées par défaut.
- `undo`/`redo` restaurent également le document de référence pour que Reset reste cohérent après annulation d’un import.
- `nextObjectId` reste monotone après annulation, Reset et import : ce compteur technique n’est pas un choix de composition à restaurer. Le document et le checkpoint reçoivent le même compteur avant restauration, pour éviter de réutiliser l’identité d’un objet supprimé.
- Les objets Three.js et ressources GPU sont reconstruits/restaurés par l’adaptateur, pas par l’UI.
- Un changement de moteur vide l’historique : les checkpoints d’un autre moteur ne sont pas rejoués implicitement. L’historique des éditions reprend dans le moteur hybride.
- La fidélité du checkpoint dépend de l’adaptateur ; le faux moteur vérifie ce contrat avec des positions simulées.

## Opérations de runtime et annulation

`frameAll` et `setPaused` passent par `adapter.perform`. `exportImage`, `compare`, `startRecording`, `stopRecording`, `playRecording`, `stopPlayback`, `rewindRecording`, `exportAnimation`, `exportMuteExtract` et `cancelOperation` sont des points d’intégration. Ils sont disponibles seulement si annoncés dans `capabilities.commands`. `exportMuteExtract` rejoue la scène témoin bois (une mascotte, un rebond) dans l’archive PNG existante. Le manifeste peut porter `medium: "png-sequence"` et une note ; ce n’est pas un fichier vidéo.

Après cadrage, l’adaptateur retourne `data: {camera: {position, target}}`. Le service valide cette caméra, la sauvegarde dans le document et crée une seule entrée d’historique. Le checkpoint pris avant le cadrage permet de l’annuler. Un ancien adaptateur sans caméra peut encore cadrer mais ne satisfait pas la persistance du cadrage.

Pendant une opération longue, le service publie `simulation.status = busy` et refuse les mutations. `cancelOperation`, `stopPlayback` et `stopRecording` contournent la queue : ils peuvent interrompre une opération encore en cours. L’adaptateur doit relier ces interruptions à son `AbortController` et ne résoudre l’opération originale qu’après libération des ressources.

`presentation.operation` identifie la commande longue active. Pendant `playRecording`, `setPaused` contourne aussi la queue : Pause/Reprendre agit immédiatement sur la lecture, tandis que le statut reste busy pour verrouiller les éditions. La lecture repart du début et son arrêt retrouve la scène interactive ; son état de pause est restauré à la fin. Le runtime restaure le checkpoint interactif avant de résoudre playRecording. Rewind est indisponible tant que la lecture n’est pas arrêtée.

L’export d’image demande `size: 1080 | 2160` et un ratio entre 0,25 et 4. L’export animé demande `fps: 30 | 60` et la taille. Un bouton visible ne suffit pas à considérer ces services implémentés. Le runtime doit produire un artefact réel et annoncer précisément ses capacités.

## Commandes enregistrées et relecture

`src/app/replay-command.ts` fournit le contexte portable des éditions. `captureRecordedCommand(command, {document, selection, nextDocument})` s’appelle avant la mutation runtime et retourne une intention à enregistrer seulement après son succès. La sélection contient les IDs du document précédent. Sans sélection, une suppression cible explicitement la dernière lettre éligible, Recentrer cible tous les objets, et une modification de couleur ou recette conserve la cible « prochains objets » avec `selection: []`.

Le champ optionnel `selection` complète les intentions `command` des clips v1 sans changer leur version. Les anciens clips restent lisibles : leurs commandes utilisent la sélection courante du lecteur, initialement vide. Une cible enregistrée supprimée produit `ReplayCommandError` avec `code: "missing-target"` et la liste `targets`, avant toute modification. Elle n’est jamais remplacée par la dernière lettre restante.

Reset peut viser une scène antérieure au début de l’enregistrement. La capture exige donc son `nextDocument` validé et sérialise cette intention sous forme de `loadScene`. Le lecteur retrouve la véritable scène cible, plutôt que de supposer qu’elle correspond au document de départ du clip.

```ts
// Une instance par clip préparé, conservée entre toutes ses commandes.
const replay = createDocumentCommandReplay(replayAdapter, initialDocument);
await replay.apply(intent);

// Horloge indépendante de l’âge de la scène et des reconstructions.
const timeline = new RecordingTimeline();
timeline.advance(simulatedSeconds); // seulement quand la simulation interactive avance
recorder.record(intent, timeline.elapsedMs);
const clip = recorder.finish(timeline.elapsedMs);
```

L’adaptateur de relecture applique le document par l’API moteur habituelle. Ses checkpoints doivent aussi restaurer sa référence au document et la présentation. Son `perform(setPaused)` accepte les pauses structurelles de l’éditeur sans interrompre le transport : `ReplayClock` possède les pas de simulation pendant la lecture et la capture. L’horloge d’enregistrement ne revient pas à zéro après une édition, un Reset ou un changement de moteur ; elle plafonne à 120 secondes et expose `complete`.

Ces helpers n’enregistrent pas des checkpoints physiques comme des commandes. L’intégration doit terminer explicitement le clip avant un retour d’historique ou une restauration non représentable, et conserver ce clip. Elle doit également arrêter et signaler un échec d’enregistrement sans annoncer l’échec d’une édition déjà appliquée. `scripts/verify-replay-commands.ts` couvre les cibles, la compatibilité des clips, les refus sans mutation, Reset, les IDs après annulation et l’horloge indépendante.

## Format de scène et bibliothèque locale

`encodeScene` valide puis sérialise. `decodeScene` limite l’entrée à 2 Mo puis valide. Le format v1 contient nom, texte, objets, paramètres, position initiale, moteur, lumière, caméra, sol et profils. Les IDs sont uniques. Le texte sans espaces doit correspondre, dans l’ordre, aux caractères non blob. Une autre version ou une valeur non finie est refusée.

Ce format stocke la **composition**, pas un instantané universel de simulation. Les checkpoints utilisés pour annuler restent dans la session. Un export de l’état physique courant nécessite un schéma dédié et un adaptateur qualifié ; l’UI ne doit pas annoncer cette capacité à partir du seul JSON v1.

```ts
import { SceneLibrary, LibraryError } from "../app/index.ts";
const library = new SceneLibrary(); // IndexedDB : jelly-text-library, magasin scenes
const saved = await library.save({ name: "Essai", document: app.getState().document, thumbnail: null });
const { items, warnings } = await library.list();
const scene = await library.load(saved.id);
const result = await app.dispatch({ type: "loadScene", scene });
```

| Méthode | Résultat et comportement |
| --- | --- |
| `save({id?,name,document,thumbnail?})` | ID absent = nouvel élément ; ID présent = mise à jour d’un élément existant. Valide avant écriture. Ne modifie pas le document vivant. |
| `list()` | `{items,warnings}` trié par modification décroissante ; une scène invalide est isolée et signalée sans cacher les autres. |
| `load(id)` | Document validé indépendant ; aucun remplacement de scène automatique. |
| `rename(id,name)` | Modifie ensemble métadonnées et nom dans le JSON. |
| `duplicate(id)` | Nouvel ID, même nom autorisé, mêmes données et vignette. |
| `remove(id)` | Retourne `recoveryId` après suppression confirmée. |
| `undoRemove(recoveryId)` | Restaure l’élément avec son ID ; refuse une collision. Les cinq dernières suppressions sont récupérables pendant cette session du service. |

Les noms doublons sont autorisés : les IDs sont l’identité. Les vignettes sont des `Blob | null`. Créer des URL avec `URL.createObjectURL` dans le panneau puis les révoquer à sa destruction ; le service ne crée pas d’URL persistante.

Les méthodes de bibliothèque rejettent une `LibraryError`, différente de `CommandResult`. Les codes sont `invalid-name`, `invalid-scene`, `storage-unavailable`, `quota`, `not-found`, `conflict` et `storage-error`. Une erreur de quota ne doit jamais être présentée comme une erreur de format. Les écritures IndexedDB ne sont considérées réussies qu’à la fin de leur transaction.

Pour les tests UI : `new SceneLibrary(new MemoryLibraryBackend())`. Ce backend ne persiste pas après rechargement. Le moteur de stockage est injectable ; les tests de ce lot exercent validation, duplication, récupération, corruption isolée et erreurs de quota sans prétendre tester un navigateur réel.

## Vérification et limites restantes

`scripts/verify-app.ts` couvre les commandes réelles, la validation avant mutation, les répétitions, les transactions, les checkpoints physiques, l’annulation concurrente, les versions, les limites laboratoire et les erreurs du stockage. Exécuter via Portly conformément à `AGENTS.md`.

L’intégration runtime doit encore démontrer chaque capacité avec son rendu réel, ses gestes et ses ressources. Les chiffres de performance, le rendu des caustiques, le laboratoire GPU et les exports ne sont pas validés par les tests de ce service. Une interface de référence dans `src/ui/chrome.ts` exerce maintenant ces contrats via `mountChrome(root, app, options?)`. Elle expose `dispose`, `setDiagnostics`, `setProgress`, `focusCapture`. Les lots UI G01–G18 décrits dans `docs/grok/README.md` restent à finaliser et qualifier : cette interface n’implémente pas encore toutes leurs variantes et previews.
