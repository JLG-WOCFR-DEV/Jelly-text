# Lots Grok — transmission exécutable, contrat v1

Passation actuelle, validée par le propriétaire : [personnage — performances et qualification, 25 septembre](relais-2026-09-25-personnage.md). Lanceur : `lancer-personnage-2026-09-25.sh` (aperçu par défaut, `--execute` pour la transmission autorisée). Voir le [journal de lancement](lancement-personnage-2026-09-25.md) pour l’état effectivement observé de Grok.

Les relais G12–G16 ci-dessous restent historiques. Ne pas reprendre automatiquement l’ancien prompt G16 : son composant et ses tests existent déjà. Le nouveau relais définit une exception limitée pour `src/graphics/mascot.ts` ; la réservation générale du moteur ci-dessous continue de s’appliquer aux autres fichiers.

Ces lots sont des travaux d’interface à réaliser après intégration des capacités dont ils dépendent. Le contrat public est documenté dans [`../contracts.md`](../contracts.md). Les types et les services existent dans `src/app/index.ts`. La présence d’un type pour une fonction future ne prouve pas que le runtime l’implémente.

Une **interface de référence** est maintenant livrée dans `src/ui/chrome.ts` et `src/style.css` pour exercer les fondations : barre principale, panneau fermé par défaut, recettes, paramètres, lumière, profils, fixtures, brouillon texte, bibliothèque, import/export et commandes d’animation/diagnostic. Elle ne clôt pas les lots G01–G18 : Grok reprend les composants, états avancés, previews, finitions et parcours après recette réelle. Les fonctions non annoncées par le runtime sont désactivées. `src/ui/fixtures.ts` convertit explicitement les fixtures de diagnostic vers SceneDocument v1.

## Règles communes à toutes les tâches

- Démarrer sur le dernier code intégré. Une branche par lot : `codex/grok-gxx-description`.
- Lire `app.getCapabilities()` ; ne jamais afficher une fausse réussite pour un service indisponible.
- Les fichiers autorisés ci-dessous sont des frontières. `src/runtime.ts`, `src/input.ts`, `src/app/**`, `src/physics/**`, `src/sdf/**`, `src/graphics/**`, `src/constants.ts` et `src/flavors.ts` restent réservés à Codex.
- Importer les types et fonctions de `src/app/index.ts`, jamais le monde ou le renderer.
- Aucun nouveau framework, store global indépendant, coefficient physique ou propriété Three.js.
- Les commandes renvoient leur valeur acceptée via l’état. Ne pas garder une valeur divergente dans le contrôle après un refus.
- Respecter `AGENTS.md` : `portly status`, serveur existant sain ou serveur Portly, vérifications bornées avec `portly temp` puis `portly wait`.
- Une tâche livre code, parcours validés, captures pertinentes, erreurs restantes et liste des fichiers modifiés. Une capacité moteur manquante devient une reproduction et une demande d’API précise.
- Avant une modification d’un fichier partagé comme `src/style.css` ou `src/ui/chrome.ts`, vérifier qu’aucun autre lot ne l’édite en parallèle. Ajouter un fichier de composant propre au lot quand c’est possible.
- Les tests de composants utilisent `createMockApp()`. Les vérifications visuelles finales utilisent le runtime réel. Une absence de capture réelle est indiquée comme non vérifiée.

## État de préparation

| Lots | Fondations du service disponibles | Preuve runtime encore requise |
| --- | --- | --- |
| G01, G02, G05 | État, abonnements, commandes, sélection, historique | Branchement du chrome et des gestes |
| G03, G04, G06 | Registre, recettes, commandes lumière | Paramètres et lumière effectivement appliqués |
| G07 | Profils, capacités, transitions validées | Moteur volumétrique réellement disponible |
| G08 | Commande compare et interruption | Protocole, mesures et captures réelles |
| G09 | Chargement de scène validé | Fixtures et vignettes qualifiées par Codex |
| G10 | Contrat indépendant du viewport | Gestes réels, cadrage et caméra adaptés |
| G11 | Texte, géométrie, `applyText` | Fait — `src/ui/text-editor.ts`, recette `docs/verification/g11-text.md` |
| G12 | Sélection, duplication, historique | Fait — `src/ui/selection-actions.ts`, recette live `docs/verification/g12-selection.md` |
| G13 | Format v1, sauvegarde et import | Fait — `src/ui/save-dialog.ts`, `src/ui/import-dialog.ts`, recette live IndexedDB `docs/verification/g13-save.md` |
| G14 | Bibliothèque locale et récupération | Fait — `src/ui/library-panel.ts`, recette live IndexedDB `docs/verification/g14-library.md` |
| G15 | Commande d’export validée | Fait — `src/ui/image-export-dialog.ts`, recette live WebGPU `docs/verification/g15-export.md` |
| G16 | Commandes et interruption | Fait — `src/ui/animation-panel.ts`, recette `docs/verification/g16-animation.md` |
| G17 | Libellés d’aide | Fait — `src/ui/help.ts`, recette `docs/verification/g17-help.md` |
| G18 | Recette de livraison | Fait — `docs/verification/g18-livraison.md`, Chrome `tmp_1a40813f` |

## G01 — Structure de l’interface · 3 points

**But.** Faire apparaître une interface discrète et utilisable sans recouvrir inutilement la matière.

**Prérequis.** C01 intégré ; abonnement au vrai `JellyApp` fourni au point d’entrée du chrome. Développement possible sur `createMockApp` en attendant.

**Fichiers autorisés.** `src/ui/shell.ts`, `src/ui/controls.ts`, `src/ui/chrome.ts`, styles de ces composants, `scripts/verify-ui-shell.*`. Aucun changement du runtime pour monter le panneau.

**Comportement.** Au départ aucun panneau ouvert. Un panneau principal ouvert à la fois, contrôlé par `presentation.panel` et `openPanel`. Les états ready/busy/error ont une zone de statut commune. Les panneaux fermés sont `hidden` ou retirés du DOM, donc absents de la tabulation. Leur zone extérieure reste transparente aux événements pour le canvas. Les surfaces interactives arrêtent la propagation avant le geste scène.

**Contrat.** Le point de montage reçoit `{app, reportOcclusion?}` depuis Codex. Si `reportOcclusion` manque, demander ce callback avec les rectangles visibles ; ne pas importer la caméra pour la déplacer. Nettoyer ResizeObserver et abonnements à la destruction.

**Recette.** Ouvrir/fermer successivement deux panneaux, tabuler, activer par Espace/Entrée, cliquer le canvas autour du panneau, démonter/remonter. Aucun reset, sélection perdue, focus invisible ou abonnement en double. Captures fermée, ouverte et erreur.

## G02 — Barre principale · 3 points

**But.** Donner accès à saisie, matière/couleur, pause, cadrage, réglages et reset.

**Prérequis.** C02 intégré et `setPaused`, `frameAll`, `reset` annoncées dans les capacités.

**Fichiers autorisés.** `src/ui/toolbar.ts`, branchement dans `src/ui/chrome.ts`, styles de toolbar, tests UI de ce lot.

**Contrat.** `setPaused({paused})`, `frameAll`, `reset`, `undo` et `openPanel`. Le focus de saisie est fourni par un callback du composant existant ; ne pas créer un deuxième système d’insertion clavier.

**Comportement.** Pause/Reprise reflète `simulation.paused`. Reset restaure la scène initiale ; présenter immédiatement Annuler si `history.canUndo`. Les commandes sont désactivées pendant busy. Une erreur reste visible et conserve les objets. Un clic bouton ne doit ni ajouter une lettre, ni attraper la scène. Les raccourcis s’effacent devant un champ éditable ou une composition IME.

**Recette.** Après un drag : pause, reprise, cadrage, reset, undo. En cours d’édition : Retour arrière, Cmd/Ctrl+A et Cmd/Ctrl+Z restent dans le champ. Le canvas doit encore répondre après retour depuis les boutons.

## G03 — Panneau Matière/Fusion · 3 points

**But.** Exposer souplesse, adhérence et fonte, puis les paramètres avancés.

**Prérequis.** C04 avec paramètres annoncés dans `parameterIds` ; transactions et checkpoint réels.

**Fichiers autorisés.** `src/ui/material-panel.ts`, composant slider commun, styles correspondants, tests UI.

**Contrat.** `getParameterDefinitions`, `setParameter`, `setFusionMode`, `beginTransaction`, `commitTransaction`, `cancelTransaction`.

**Comportement.** Afficher en priorité softness/adhesion/melt ; préserver les lettres dans le groupe avancé. Lire bornes, pas, unités et descriptions du registre. La cible est la sélection ; sans sélection, les prochains objets. Montrer cette cible explicitement. Une sélection avec valeurs différentes affiche un état multiple jusqu’au premier changement.

**Geste.** Au début du slider, attendre toute commande antérieure puis ouvrir une transaction. Envoyer les valeurs de prévisualisation dans l’ordre. Au relâchement/fin d’édition clavier, valider une fois. Pointercancel/Escape annule. Ne pas valider à chaque `input`. Éviter de reconstruire tout le panneau à chaque publication.

**Erreurs.** Un refus replace la valeur acceptée. Pour un paramètre demandant une reconstruction, présenter une action explicite Appliquer puis envoyer `restart: true`. Ne pas décocher artificiellement une option pour contourner une capacité absente.

**Recette.** Glisser dix fois puis annuler une fois ; répéter avec les flèches ; annuler au milieu ; tester sélection multiple, absence de sélection, mode fusion off, paramètre incompatible et refus.

## G04 — Recettes · 2 points

**But.** Choisir Bonbon, Gelée, Slime ou Sirop avec une explication compréhensible.

**Prérequis.** C04/C05 qualifiés et `applyRecipe` implémentée dans le runtime.

**Fichiers autorisés.** `src/ui/recipe-picker.ts`, assets de vignettes fournis par Codex, styles et tests.

**Contrat.** `RECIPES`, `applyRecipe`, `document.defaults.recipeId` ou `objects[].recipeId` selon sélection.

**Comportement.** Lire nom/description/compatibilité du registre. Ne pas inclure de constantes de souplesse dans le composant. Afficher Personnalisé pour custom, Plusieurs matières pour une sélection différente. Un changement de couleur ne met pas la matière à custom. Rétablir la recette réapplique son ID à la cible courante. Une recette ne modifie jamais cadrage ou géométrie.

**Recette.** Choisir chaque recette compatible, modifier un paramètre, rétablir, charger une scène personnalisée. Vérifier les états multiples et moteur incompatible. Les vignettes doivent provenir des recettes réelles, sinon afficher un aperçu neutre sans promesse visuelle.

## G05 — Couleurs et sélection · 2 points

**But.** Colorer un ou plusieurs objets sans perdre la sélection.

**Prérequis.** Sélection persistante du runtime ; `setColor`.

**Fichiers autorisés.** `src/ui/color-picker.ts`, styles, remplacement du sélecteur actuel dans chrome, tests.

**Contrat.** `COLOR_OPTIONS` expose id/label/swatch (`lime`, `strawberry`, `blueberry`, `lemon`), `setColor`, `presentation.selection`, `document.objects`, `document.defaults.flavor`. Ne pas retoucher `flavors.ts`.

**Comportement.** Sans sélection : « Prochains objets ». Avec sélection : nombre d’objets ciblés. Plusieurs couleurs : état mixte. Chaque pastille possède un nom accessible et une cible au moins 44 px ; sa représentation peut rester petite. Navigation par flèches dans le groupe et sélection par Entrée/Espace. Ne pas forcer le focus vers le clavier de saisie après choix.

**Recette.** Un objet, plusieurs objets, aucun objet, couleurs mixtes, couleur après relâchement du drag. Vérifier que les futurs objets seuls prennent la couleur par défaut.

## G06 — Lumière et sol · 3 points

**But.** Ajuster l’éclairage de la matière et son support.

**Prérequis.** C05 : véritable lumière partagée et commandes `setLight`/`setFloor`.

**Fichiers autorisés.** `src/ui/light-panel.ts`, styles, tests UI. Aucun `THREE.Light` dans le panneau.

**Contrat.** `LIGHT_PRESETS`, `setLight({value})`, `setFloor`, `document.light`, `document.floor`.

**Comportement.** Presets soft/side/back avec noms Studio bleu/Lumière latérale/Contre-jour. Sliders azimut/élévation/intensité à leurs bornes contractuelles. Modifier un slider passe en custom. Grouper le geste en transaction. La valeur suit aussi une modification par un éventuel outil de scène. N’afficher « Lampe dans la scène » que si Codex fournit sa commande ; aucune commande correspondante n’existe encore dans v1.

**Recette.** Déplacer la lumière, observer les caustiques réelles, choisir un preset, réinitialiser seulement la lumière, changer le sol, annuler. Vérifier que les lettres restent identiques.

## G07 — Moteur, qualité, pause · 2 points

**But.** Présenter les qualités disponibles et un accès explicite au laboratoire quand il existe réellement.

**Prérequis.** C06 ; C07 uniquement pour l’activation volumétrique.

**Fichiers autorisés.** `src/ui/engine-panel.ts`, styles, tests UI.

**Contrat.** `getCapabilities`, `QUALITY_PROFILES`, `LAB_PROFILES`, `setEngine`, `setLabProfile`, `setQuality`, `setPaused`.

**Comportement.** Hybride par défaut. Volumétrique nommé Laboratoire et désactivé si absent d’availableEngines. Expliquer le départ depuis la composition initiale avant `restart: true`. Afficher trois objets maximum en laboratoire. Ne tronquer aucune scène. Auto change uniquement la qualité de rendu ; ne pas faire évoluer les sliders physiques avec les FPS. Lire la résolution effective depuis un diagnostic fourni, sans l’inventer à partir du profil.

**Recette.** Scène de 4 objets vers labo : refus et scène intacte. Scène de 3 objets : transition explicite si disponible. Profil changé, surcharge, pause. À défaut de moteur réel, tester le panneau sur fake mais signaler la transition réelle non validée.

## G08 — Comparaison A/B · 3 points

**But.** Comparer des résultats réels depuis la même composition.

**Prérequis.** C08 intégré ; `compare` et `cancelOperation` annoncées, schéma de progression/résultat documenté par l’intégration. Le simple retour `unknown` de CommandResult ne suffit pas : demander le type précis si absent.

**Fichiers autorisés.** `src/ui/comparison-panel.ts`, styles et tests sur fixtures de résultats validées.

**Contrat.** `compare({scenario})`, `cancelOperation`, capacités et événements de progression du service de comparaison. Ne pas appeler le renderer ou calculer des FPS depuis le nombre de publications UI.

**États.** Prêt → préparation A → mesure A → préparation B → mesure B → résultats. Prévoir annulé/erreur. Pendant la mesure, verrouiller scène, caméra, qualité et paramètres ; laisser Annuler utilisable. L’annulation n’attend pas que la mesure finisse.

**Résultats.** Images réelles côte à côte, profils exacts, médiane, p95, mesures CPU/GPU avec « indisponible » si absentes, ressources allouées (pas mémoire GPU totale), stabilité, export du rapport. Aucun gagnant automatique basé seulement sur une moyenne.

**Référence désormais livrée.** Le panneau Mesures conserve le résultat après le retour à la scène interactive : protocole, ligne par moteur/passage, médiane et p95 de frame, médiane GPU disponible, buffers, particules, captures PNG réellement retournées et export JSON. Les captures/manches absentes, échecs ou protocoles incomplets sont signalés. Le raffinement de la progression et la visualisation détaillée des durées CPU restent à terminer ; ne pas confondre cette référence avec tout le lot G08.

**Recette.** Parcours complet, annulation en A et en B, préparation échouée, donnée GPU absente, capture manquante. Un rapport incomplet reste explicitement incomplet.

## G09 — Scènes de démonstration · 2 points

**But.** Proposer des compositions qui montrent un comportement précis.

**Prérequis.** Fixtures versionnées et validées par Codex. Ne pas créer de paramètres physiques de démonstration dans le panneau.

**Fichiers autorisés.** `src/ui/scene-picker.ts`, manifeste UI de scènes fourni, vignettes, styles et tests.

**Contrat.** `loadScene({scene})`, capacités. Une fixture doit être un SceneDocument v1 ou être transformée par une fonction publique de Codex.

**Comportement.** Nom, courte intention, vignette réelle, moteur compatible. Lettres lisibles, fusion lente, étirement, deux couleurs, jeu de lumière et scène labo. Prévenir que charger remplace la composition courante ; l’annulation hybride restaure la précédente. Ne pas proposer au laboratoire une scène dépassant sa limite.

**Recette.** Chaque vignette charge exactement la scène représentée ; reset retrouve cette scène ; undo retrouve la composition précédente ; fixture invalide refusée.

## G10 — Mobile et accessibilité UI · 5 points

**But.** Rendre les commandes utilisables sur téléphone et au clavier tout en préservant le canvas.

**Prérequis.** G01–G07 ; gestion du pointeur, cadrage et safe areas du runtime disponible.

**Fichiers autorisés.** Styles UI responsive, composants UI concernés, tests UI/accessibilité. Tout correctif de caméra ou physique revient à Codex.

**Comportement.** Panneau latéral sur desktop, panneau inférieur sur téléphone. Actions principales conservées. Le panneau ouvert respecte `env(safe-area-inset-*)` et la hauteur du clavier virtuel. Pas d’autofocus au chargement mobile ; action explicite pour ouvrir le clavier. Réserver la hauteur effectivement occupée auprès du callback de cadrage.

**Accessibilité.** Cibles principales ≥44 px, focus visible, labels, état désactivé expliqué, ordre de tabulation cohérent, fermeture Escape et retour au déclencheur. Radios/listbox suivent leurs interactions natives. Préférer contrôles HTML natifs. Mouvement réduit supprime les animations secondaires et évite les transitions forcées.

**Recette.** 390×844, 768×1024, 1280×720, zoom 200 %, clavier seul, mouvement réduit. Vérifier chevauchements, pointeurs traversant le fond du panneau, fermeture clavier et maintien du focus. Le test tactile réel est distinct d’un viewport réduit.

## G11 — Éditeur de texte · 3 points

**But.** Composer un mot sans reconstruire le moteur à chaque touche.

**Prérequis.** C09 runtime : `applyText`, géométrie et pause effectives.

**Fichiers autorisés.** `src/ui/text-editor.ts`, styles et tests.

**Contrat.** `parseText`, `applyText`, `setParameter`, `document.text`, registre des paramètres.

**Comportement.** Le champ conserve un brouillon local jusqu’à Appliquer. Annuler le brouillon retrouve `document.text`. Afficher les capitales normalisées et caractères refusés avant application. Une saisie IME reste dans le champ jusqu’à compositionend. Appliquer envoie une seule commande et une seule entrée d’historique. Les formes existantes sont remplacées au succès ; les blobs sont conservés. Le studio passe en pause.

**Limite actuelle.** Le registre de glyphes fournit la vérité sur accents et ponctuation. Aucun catalogue de polices importées dans v1. Ne pas ajouter une fausse liste de polices.

**Recette.** JELLY, AAAA, collage avec espaces, texte vide, caractère refusé, annulation du brouillon, modification alors que la simulation tourne. Retour arrière ne supprime pas aussi un objet de scène.

## G12 — Sélection et historique · 2 points

**But.** Exposer duplication, suppression, alignement, recentrage, annulation et rétablissement.

**Prérequis.** C09 checkpoints physiques qualifiés.

**Fichiers autorisés.** `src/ui/selection-actions.ts`, styles, tests ; aucun picking SDF ni manipulation directe de corps.

**Contrat.** `presentation.selection`, `duplicateSelection`, `deleteSelection`, `alignSelection`, `recenter`, `undo`, `redo`, `history`.

**Comportement.** Dupliquer demande ≥1 objet ; aligner ≥2 ; recentrer sans sélection agit sur toute la scène. Les labels Annuler/Rétablir utilisent undoLabel/redoLabel. L’historique est désactivé pendant une transaction et selon les capacités du moteur. Les raccourcis laissent les champs éditables gérer leur propre historique.

**Recette.** Supprimer deux objets et annuler ; dupliquer puis rétablir ; aligner puis annuler ; défaut sans sélection ; moteur sans historique. L’UI peut afficher une sélection reçue mais ne réimplémente pas la sélection dans le canvas.

## G13 — Sauvegarder et charger · 3 points

**But.** Enregistrer localement une composition et importer un document valide sans perdre la scène courante sur erreur.

**Prérequis.** `SceneLibrary`, `encodeScene`, `decodeScene` et `loadScene` runtime disponibles. Recette IndexedDB en navigateur réel requise avant livraison.

**Fichiers autorisés.** `src/ui/save-dialog.ts`, `src/ui/import-dialog.ts`, styles et tests. Aucune modification du schéma ou du backend.

**Contrat.** Instance partagée de `SceneLibrary`, `library.save`, `library.load`, `app.dispatch({type:'loadScene',scene})`, `LibraryError`. Les méthodes de bibliothèque jettent des erreurs typées ; dispatch retourne un résultat.

**Comportement.** Demander un nom local ; noms identiques autorisés avec IDs distincts. Enregistrer un document avec son nom sans changer la scène vivante. Importer lit le fichier, appelle decodeScene puis loadScene. Ne remplacer rien en cas d’erreur. Si sauvegarde et import se chevauchent, verrouiller les boutons pertinents.

**Messages.** Quota : stockage plein ; invalid-scene : format invalide ; storage-unavailable : stockage indisponible. Proposer export JSON lorsque le stockage échoue, via la fonction existante, sans annoncer la sauvegarde locale comme réussie.

**Recette.** Nom accentué, doublons, nom vide, JSON invalide, version inconnue, coordonnées NaN, quota simulé, stockage indisponible, rechargement navigateur. Indiquer « composition » : le JSON v1 ne conserve pas toutes les vitesses physiques instantanées.

## G14 — Bibliothèque locale · 3 points

**But.** Retrouver, renommer, dupliquer et supprimer ses compositions.

**Prérequis.** G13 ; instance de SceneLibrary partagée.

**Fichiers autorisés.** `src/ui/library-panel.ts`, styles et tests.

**Contrat.** `list`, `load`, `rename`, `duplicate`, `remove`, `undoRemove`. `list` retourne `{items,warnings}` ; les items ont id/name/modifiedAt/engine/thumbnail.

**Comportement.** Tri par modification décroissante fourni par le service ; filtre local insensible à la casse sur le nom. Bibliothèque vide avec action explicite pour sauvegarder la scène. Une vignette absente utilise un placeholder ; aucune image ne bloque l’ouverture. Générer/révoquer les URLs de Blob lors du montage/démontage. Une scène corrompue produit un avertissement isolé ; les autres restent visibles.

**Suppression.** Après succès, afficher Annuler avec le recoveryId. Le service conserve les cinq dernières suppressions dans cette session. À l’échec de récupération, conserver un message précis. Ne pas transformer une suppression de bibliothèque en suppression d’objets dans le canvas.

**Recette.** Vide, 20 éléments, mêmes noms, filtre, vignette absente, scène corrompue, suppression/annulation, démontage. Tester reprise après rechargement : les scènes persistent, les jetons de récupération de suppression ne persistent pas.

## G15 — Export image · 3 points

**But.** Exporter un cadrage réel en 1080 ou 2160 pixels sur le grand côté.

**Prérequis.** Runtime exportImage qualifié ; type du résultat/artefact livré par Codex ; cancelOperation disponible si export long.

**Fichiers autorisés.** `src/ui/image-export-dialog.ts`, styles et tests UI.

**Contrat.** `exportImage({size,ratio})`, `cancelOperation`, progression runtime. Ne pas utiliser une capture du DOM, des panneaux ou un canvas de preview redimensionné pour simuler un rendu haute résolution.

**États.** Réglages → aperçu → export → succès/erreur/annulé. Ratios initiaux 1:1, 4:3, 16:9 et 9:16. Tailles 1080/2160. Le fond de scène est inclus ; aucune case Fond transparent tant qu’une capacité vérifiée ne l’autorise.

**Recette.** Dimensions exactes, ratio, image non vide, cadrage correspondant, nom de fichier, annulation, erreur de ressources. Les réglages de scène restent inchangés après l’export. Un téléchargement commencé n’est pas la preuve que le fichier se trouve déjà sur disque.

## G16 — Lecture et animation · 3 points

**But.** Donner accès à l’enregistrement des gestes, leur lecture et la capture animée.

**Prérequis.** C10 runtime intégré avec durée, état de lecture, formats et résultat d’export typés. Les commandes seules ne suffisent pas.

**Fichiers autorisés.** `src/ui/animation-panel.ts`, styles et tests UI sur fixtures du service.

**Contrat.** startRecording/stopRecording/playRecording/stopPlayback/rewindRecording/exportAnimation/cancelOperation, événements et résultats du service de capture.

**Comportement.** Afficher clairement Simulation libre, Enregistrement ou Lecture. Durée fournie par la timeline réelle. Désactiver une commande incompatible avec l’état en cours. Un seul export à la fois. Progression = frames produites / frames attendues, jamais une minuterie arbitraire. Montrer uniquement les formats réellement encodés. Une scène modifiée invalide l’enregistrement selon la politique du service et affiche le motif.

**Boucles.** Employer « boucle » uniquement pour un preset/rapport qui vérifie la continuité début/fin. Ne pas qualifier une simulation libre de boucle parfaite.

**Recette.** Enregistrer/arrêter/lire, pause/retour au début, export annulé, format absent, scène modifiée, enregistrement incompatible. Le panneau ne simule pas lui-même les frames manquantes.

## G17 — Aide · 1 point

**But.** Rendre les premiers gestes et les limites compréhensibles.

**Prérequis.** Libellés et comportements intégrés.

**Fichiers autorisés.** `src/ui/help.ts`, textes d’aide et styles.

**Contenu.** Saisir, sélectionner, attraper, relâcher, rapprocher, étirer ; trois paramètres principaux ; raccourcis réellement branchés ; différence Hybride/Laboratoire si disponible. L’aide utilise des exemples courts, pas les noms des algorithmes ou des buffers.

**Comportement.** Premier usage dismissable sans empêcher la scène. Aide réouvrable. Aucun autofocus mobile ni appel répétitif au clavier. Ne pas annoncer coupe, polices, marbrures ou export transparent avant leur livraison.

**Recette.** Premier lancement, fermeture, réouverture, clavier, mobile, moteur indisponible. Vérifier chaque phrase contre une action réelle.

## G18 — Recette de livraison et documentation · 3 points

**But.** Fournir des preuves réutilisables et des reproductions précises.

**Prérequis.** À exécuter au fil des lots, après leurs tests.

**Fichiers autorisés.** `docs/verification/gxx-*.md`, captures dans `artifacts/verification/gxx/`, scripts de parcours UI autorisés par Codex. Aucun correctif physique improvisé.

**Rapport.** Lot/commit, navigateur/version, viewport/DPR, moteur/profil, scénario, résultat attendu, résultat observé, capture, commande Portly et code de sortie. Séparer tests fake, tests service, recette navigateur et mesure GPU réelle.

**Reproductions minimales obligatoires.** JELLY et AAAA saisis rapidement ; une suppression ; pointercancel ; slider annulé ; couleur de sélection ; import invalide préservant la scène ; limite laboratoire sans suppression ; annulation d’une opération longue ; mobile sans chevauchement.

**Clôture d’un lot.** Tous ses critères sont vérifiés ou signalés non vérifiés avec la raison. Aucun « terminé » pour une capture absente, un service indisponible ou un test qui a seulement compilé. Les défauts du moteur sont transmis à Codex avec la scène et le geste qui les déclenchent.
