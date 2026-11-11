# Contre-vérification A6 et recettes de marche

11 novembre 2026. Codex, branche `codex/020-controle-a6`, créée depuis la fusion **db573c7** de `claude/019-collecte`. Deux sujets : relire **00253f6**, puis examiner les échecs intermittents de `island` et `town-challenges`. La relecture favorable d’Opus sur les suites précédentes a été lue. Aucun fichier de moteur, de simulation, de rendu ou de sauvegarde n’est modifié ici.

## Réserve P2 A6 levée

Le correctif ne somme plus les durées des images pour obtenir l’instant du pilote. Le second argument du callback est un nombre de pas exécutés ; `onGrid` avance cet entier sur la grille physique, pour l’appel à `village.drive` et pour le temps global. Les deux appelants utilisant ce second argument sont adaptés. Les autres appels à `stepInteractive` n’en dépendaient pas.

`verify-fixed-step` passe ses **427 assertions**, dont les 35 secondes alternant 48/12 pas au-delà de la frontière de 30 secondes. Mon propre scénario reprend les fonctions du test avec ces mêmes images : temps **35 exactement** dans les deux cas, positions identiques au bit près, écart maximal **0**. Le contre-exemple initial atteignait 0,247874496 m. Preuve : `artifacts/020/controle-a6/clock-35.json`. **Avis favorable sur 00253f6 ; la réserve P2 est levée.**

## Fontaine : le rouge a été reproduit

Le rapport rouge d’Opus a été retrouvé et examiné, avec sa capture : pas de `town-fountain` dans le registre, mascotte en `(-0.339, 0.252, -0.353)`, sur le plateau central. Ce n’était pas simplement une bulle disparue après une réussite.

Le même échec s’est ensuite produit sur ce worktree, dans la recette complète sans modification du pilotage : attente de la bulle expirée après 15 s, registre contenant seulement `town-tower`, pose finale `(-0.374, 0.252, -0.352)`, GPU à 98 % au départ. Le nouveau diagnostic montre un canvas **visible, avec le focus**, et une animation qui avance. Le personnage reste immobile sur le plateau : la condition de baignade ne s’accumule pas. Rapport rouge conservé dans `final-town-challenges/review.json`. Mon lot de tests a alors été arrêté par Portly pour diagnostiquer ; sa suite village partielle ne vaut pas validation complète.

Réduction du scénario : une marche vers la fontaine seule, avec les prérequis de coach conservés, donne quatre succès puis le même échec au cinquième passage. Une autre comparaison conserve la tour avant la fontaine. Les images espacées uniformément de 200 ms et un retard de 200 ms sur l’acquittement du premier relâchement n’ont pas, à eux seuls, reproduit le défaut. Le placement direct à l’ancien point obtient aussi le bain : c’est **l’approche et son arrêt**, pas le point posé sans mouvement, qui peuvent finir sur le plateau.

### Changement de cible, mêmes conditions de réussite

L’ancien point `[-.2, -.185]` plaçait le centre visé à seulement **14,4 mm du bord du plateau**, dans les unités du monde. La tolérance de marche et le mouvement résiduel pouvaient laisser la mascotte sur ce support. La nouvelle cible est le milieu de la bande d’eau entre le rayon du plateau et le rayon intérieur de la margelle, calculé depuis `TOWN` et `TOWN_ART` : `[-.2, -.1625]` dans le plan. Sa marge géométrique par rapport à chacun de ces deux bords est **54,9 mm**.

La comparaison ne change que la cible : **trois succès sur trois** avec la tour jouée auparavant. Le personnage termine dans l’eau (`y = 0,153`) et le défi est réellement enregistré. `target-comparison.json` conserve les résultats. Les deux rouges précédents restent archivés, notamment `fountain-old-5/review.json`.

Le pilote commun `walkTownTo`, les touches, la période de 80 ms, les tolérances, les délais et les assertions restent inchangés. La bulle doit toujours être visible, le défi doit être obtenu par le jeu et le compteur final doit annoncer 3/4 défis de ville. **Aucune conclusion générale n’est tirée sur toutes les marches sous images longues.**

## Diagnostics ajoutés

- `review-island.mjs` conserve chaque segment visé et les relevés existants de position, temps simulé et contacts. Un échec n’effacera plus le parcours qui l’a précédé.
- `review-town-challenges.mjs` relève le GPU avant le lancement et appelle le diagnostic borné `captureFailureState` lors d’un échec : visibilité, focus, élément actif, évolution de l’animation et capture. Une erreur de diagnostic ne remplace pas l’erreur fonctionnelle d’origine.

Deux sondes négatives vérifient ces branchements : limite d’une marche réduite à un pas dans une copie de la recette d’île ; exception identifiable dans une copie de la recette de ville. Ces **rouges injectés** sont séparés des échecs réels ; les rapports conservent bien les traces et l’erreur initiale. Prototypes et journaux sont rangés sous `artifacts/020/controle-a6/`.

## Vérifications finales

Types racine et packages, **119/119 tests** (`node scripts/run-tests.mjs all`), build et `verify-dist` verts : Portly **tmp_683a99db**, 195 s. Le test de pas fixe conserve ses 427 assertions. Ce contrôle suit le changement de cible de la recette.

Recettes sur le serveur Portly propre au worktree, port **5274**, avec le code figé : `tmp_d89863eb`, sortie **0**, 1 727 s :

- **Île verte**, six segments tracés ; échec intermittent d’origine non reproduit.
- **Trois recettes complètes `town-challenges` vertes**, avec les trois défis réellement enregistrés et le compteur final vérifié ; GPU au départ 80, 82 et 79 %.
- **Cas tour/fontaine à images de 200 ms vert**, GPU à 86 % au départ. Cette copie s’arrête après la fontaine : ce n’est pas une quatrième recette complète de ville.
- **24/24 recettes village vertes au premier essai**, de 22:22:14 à 22:46:20 UTC. GPU du lanceur **6–91 %**, des recettes **6–98 %** ; aucune erreur relevée dans les rapports.

Captures regardées : l’ancien rouge sur le plateau, la réussite dans l’eau et sa bulle, la plage de l’île et le carnet de givre à 320 px. Résultats dans `validation-results.json`, `validation-summary.json` et `village-validated/results.json` ; journal Portly dans `validation.log`. Les rapports rouges précédents sont conservés à part.

Cadence : **non mesurée**. La garde de `--set performance` refuse d’abord à **77 % de GPU** (Portly `tmp_5ccd392e`, `performance/results.json`), puis à **81 %** après la fin de toutes mes recettes fonctionnelles (`tmp_7f4a32de`, `performance-final/results.json`, journal `performance-final.log`). Les deux sorties sont **75**, sans ouvrir de scène. Les recettes fonctionnelles ont continué sous charge ; aucun autre projet n’a été arrêté.

## Suite

Les modifications des recettes sont de Codex, **non relues par Opus**. L’échec intermittent d’île n’est pas reproduit ; ses nouvelles traces doivent permettre de le qualifier à la prochaine occurrence. Les anciens diagnostics A2 (chargement et invite « Ramasser ») restent ouverts. Aucun push ni fusion. **La vague 2 attend toujours le feu vert du propriétaire ; C1 n’est pas ouvert.**
