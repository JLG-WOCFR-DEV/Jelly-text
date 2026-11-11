# A5 — relecture de Codex et garde des erreurs de rendu

11 novembre 2026. Branche `codex/020-relecture-a5`, créée depuis `opus/020-a5` au commit **23c5481** : interface **b39d1da**, correctif de rendu **c6cd32b**. La branche des petites suites de la vague 1 reste séparée ; aucune fusion n’est faite ici.

## Périmètre contrôlé

Contrat `RuntimeUi`, injection des deux interfaces depuis les applications, branches retirées de `chrome.ts`, persistance du brouillon, annonces, commande de la mascotte, styles de la coque du jeu et chemin de chauffe du composite. Types racine/packages, tests CPU, build et `verify-dist`. Dans Chrome : jeu à 1 280, 390 et 320 px, ligne d’état, poches, recette `game`, huit cas de `water-materials`, puis jeu `village`.

La page du jeu a bien **39 descendants sous `#chrome`** au repos, sans barre ni panneaux du Studio. Le test d’architecture passe ses **246 assertions** (170 modules atteints, dont sept de `src/ui/` par les imports statiques). Les imports vers `chrome.ts` dans `runtime-ui.ts` sont des imports de types : ils ne remontent pas les panneaux dans le jeu.

Le build retrouve les deux chunks principaux annoncés : **399,06 ko** pour `announcer` et **38,91 ko** pour `app`, soit **437,97 ko**. Ce sous-total ne représente pas tous les fichiers JavaScript chargés par la page ; son HTML précharge aussi `scene`, `field`, etc. Le chunk `chrome` de 136,61 ko n’est pas dans les préchargements de la page du jeu.

## Réponses aux deux questions

**`game-chrome.ts` convient comme point d’assemblage du jeu.** Il doit rester une coque : annonces, état, commande de la mascotte et cycle de vie. Pour C4, C6 et C7, les composants de dialogue, carte de prise et Sucrophone devraient rester des modules dédiés à côté de `village.ts`, avec leurs données et actions fournies par la session du village. La voix C5 appartient au service sonore et aux événements du dialogue. Il n’est pas nécessaire de reprendre A5 ni de faire entrer ces règles dans les méthodes sans effet du contrat du Studio. L’alias de type `RuntimeUiOptions = ChromeOptions` peut être resserré lors de ces lots, sans coût de chargement aujourd’hui. Ceci est un avis d’architecture ; aucun lot de la vague 2 n’est ouvert.

**À 320 px, l’état vide ne gêne pas, mais un état non vide peut être masqué par le bandeau.** Dans la fixture ordinaire, le bandeau finit à **108 px**, l’état commence à **120 px**, et la manette commence à **450 px** sur une vue de 700 px de haut. Les poches rendent toute la coque `inert`. Un message long est lisible mais se retrouve dans un bloc de **160 × 135 px** : la largeur automatique d’un élément fixé à `left: 50%` se limite à la moitié de l’écran avant sa translation. Le texte court mesuré occupe 160 × 50 px.

**Réserve P2 — `src/style.css:812` : placer l’état sous la hauteur réelle du bandeau.** Reproduction à 320 × 700 : mercredi 30 septembre à 10 h, ouverture IndexedDB rendue indisponible dans la fixture (le véritable indicateur « Non sauvegardé » apparaît), puis message d’état contrôlé. Le bandeau mesure **122,78 px** et finit à **138,78 px** ; l’état reste à **120 px**. Ses **18,78 premiers pixels** passent derrière le bandeau, dont le niveau d’empilement est supérieur : le début du message est caché sur la capture. La règle d’A5 « sous le bandeau » n’est donc pas tenue dès que celui-ci grandit.

| Avant (A5) | Ajustement proposé | Pourquoi |
| --- | --- | --- |
| `top` suppose une hauteur fixe de bandeau. | Suivre la hauteur réelle du bandeau avec un `ResizeObserver`, positionner l’état à son bord inférieur + 12 px et libérer cet observateur au démontage. | Éviter de masquer le texte quand la date ou un avertissement ajoute une ligne. |
| `.game-status` définit seulement une largeur maximale. | Donner une largeur explicite `width: min(520px, calc(100vw - 32px))`. | Utiliser les 288 px disponibles à 320 px, plutôt qu’une colonne de 160 px qui multiplie les lignes. |

Les textes d’état de ces sondes sont **synthétiques**, posés dans le véritable nœud du jeu pour examiner sa géométrie ; aucune panne de simulation n’est prétendue. Une sonde CSS locale confirme la correction proposée : à **150,78 px** et avec **288 px** de largeur, le même texte redevient intégralement visible sur une ligne. Aucune modification de produit n’est faite pour cette démonstration. Captures : `artifacts/020/relecture-a5/ui/` et `unsaved/02-non-sauvegarde-et-etat-320.jpg`, comparaison `unsaved/03-position-et-largeur-demontrees-320.jpg`.

## Suite livrée dans les recettes

`review()` écoute l’événement `context` du navigateur, puis les messages `console` de chaque contexte, **avant la création de ses pages**. Cela couvre les pages directes, onglets, visites partagées et popups. Les messages de niveau `error` contenant `WebGPU`, `shader` ou `validation` rejoignent `report.errors` et rendent la recette rouge. `report.renderErrors` conserve leur texte, l’URL de page et l’emplacement source.

Le filtre est celui de `water-materials`, dont l’écoute locale est retirée pour éviter de compter deux fois la même erreur. Les avertissements et journaux informatifs gardent le comportement précédent. Une erreur fonctionnelle d’origine reste la cause de l’échec, avec les erreurs de rendu comme preuves supplémentaires.

Trois tests CPU exercent la remontée d’erreurs depuis plusieurs contextes, le filtre et la conservation de l’erreur fonctionnelle. Ils sont branchés sur `npm test` dans `scripts/tests.json` (**un fichier hors de la zone habituelle**, déclaré pour cette garde). Les doubles de navigateur des anciens tests de garde sont adaptés à l’abonnement d’événement.

Dans un vrai Chrome, un contrôle négatif injecte l’erreur exacte de format signalée par Opus, une erreur de shader dès l’initialisation d’un nouveau contexte et une validation dès le script de démarrage d’une popup. Le corps de la recette se termine ; sa garde la fait ensuite sortir au **code 1**, et les six messages sont conservés avec leur origine. Ce rouge est volontaire. Rapport : `artifacts/020/relecture-a5/console-negative/review.json` ; contrôle du résultat : `console-probe-result.json`.

## Résultats

- Types racine et packages : verts.
- `npm test` : **107/107 entrées vertes**, dont le nouveau fichier de trois tests.
- Gardes GPU et diagnostics de chargement : **10/10 tests verts**, lancés explicitement car la branche qui les ajoute au registre n’est pas fusionnée dans cette base.
- Build et `verify-dist` : verts ; **57 assets**, URLs relatives valides.
- Sonde visuelle et recette `game` ciblée : vertes, sans erreur de rendu.
- `water-materials` : **8/8 cas verts** (quatre surfaces, deux qualités), sans erreur de rendu, GPU à 69 % au départ.
- Suite village : **24/24 vertes au premier essai**, sans relance ni erreur de rendu. GPU du lanceur : **41 à 82 %** ; relevés faits dans les processus des recettes : **0 à 12 %**. Les deux séries de relevés sont conservées dans leurs rapports.
- Sonde de l’état à 320 px, sauvegarde indisponible : terminée, GPU à 69 %. Le chevauchement ci-dessus est une réserve visuelle ; les sondes ne lui substituent pas un faux échec fonctionnel.

Journaux et rapports locaux : `artifacts/020/relecture-a5/` (Portly `tmp_d5a5bd73`, 29 s pour types/tests/build ; `tmp_b95bb79c`, 1 065 s pour les recettes ; `tmp_0fcbbd23`, 9 s pour la dernière sonde). Captures examinées : jeu au bureau et au téléphone, état long et poches à 320 px, chevauchement et démonstration corrigée avec l’avertissement de sauvegarde. Les 34 recettes annoncées par Opus ne sont pas revendiquées comme une nouvelle campagne de Codex. Mesure de cadence : **non mesurée**.

## Avis

La séparation de l’interface est **validée**, avec une **réserve P2 à corriger sur la disposition de l’état à 320 px** avant validation complète d’A5. Le collecteur et ses tests sont une suite de Codex, **non relue par Opus**. Les limites déjà déclarées d’A5 (CSS commun et commandes du Studio encore dans le moteur) sont conservées dans son périmètre. Aucune modification du rendu, de la simulation ou des sauvegardes n’est faite par cette relecture. Aucun push ni fusion ; Codex attend toujours le feu vert du propriétaire pour la vague 2.
