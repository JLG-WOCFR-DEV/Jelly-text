# A2 — Recettes à plusieurs pages

10 novembre 2026 · Codex · branche `codex/020-a2`, empilée sur A1 corrigé. **Non relu.** Aucun fichier de rendu, de simulation ou de sauvegarde modifié.

## Changements et portée

Les recettes givre, mobilier et herbier conservaient une scène WebGPU pendant le chargement d’un visiteur indépendant. Elles terminent désormais leurs assertions sur la scène d’origine, capturent le lien, ferment cette scène, puis ouvrent le visiteur dans un contexte neuf. Le mobilier garde le lien capturé avant le rangement : les vérifications du banc partagé, du saut et du remboursement sont toutes conservées. Les rapports donnent `pagesDuringShare: 1`.

`ready()` amène explicitement la page au premier plan avant l’attente, toujours `#status[hidden]` avec 90 secondes de délai. La recette onglets active aussi la page avant ses interactions. Elle conserve ses deux pages simultanées (`simultaneousTabs: 2`), le même stockage partagé et toutes les assertions de conflit, départ et rechargement.

Le pilote Chrome de Playwright émule le focus : deux pages peuvent toutes deux publier `visibilityState: visible`. Ce comportement est documenté par [Chrome](https://developer.chrome.com/docs/devtools/rendering/apply-effects#emulate-a-focused-page) et a été observé dans le cas minimal. On ne peut donc pas compter sur `document.hidden` pour suspendre automatiquement la scène précédente. Libérer une scène devenue inutile retire une concurrence évitable ; **ce constat n’établit pas la cause du timeout historique**.

`--set village-pages` isole les quatre recettes. `review-village-loading.mjs` teste deux villages vivants dans un contexte explicite, avec `--background` pour remettre le premier devant le deuxième avant `ready()`. Le cas minimal ne remplace pas les quatre parcours complets.

Si l’attente de chargement échoue, `review.json` conserve le document, sa visibilité, son statut, le moteur et le GPU ; une capture est tentée. L’inspection est bornée à 2 secondes et la capture à 5 secondes ; un échec de diagnostic ne masque pas l’erreur initiale. Trois tests couvrent cette conservation du rouge, y compris une page non réactive et une capture impossible.

## Investigation avant ce changement

Le blocage historique sur `#status[hidden]` **n’a pas été reproduit** dans ce worktree. La campagne A1 passe les quatre recettes originales avec un GPU initial de 68 à 84 %. Trois passages supplémentaires passent 12/12, GPU de 15 à 97 % (`tmp_e3f1d409`, `artifacts/020/a2/baseline-round-{1,2,3}`). Ces passages mélangent les conditions et ne valent pas qualification libre/partagé.

Le cas minimal passe avec 65 % au deuxième chargement ; un puis deux villages de charge supplémentaires passent à 88 % puis 97 % (`tmp_33a6ffad`, `tmp_4d6b9b2c`). Les Chrome de charge n’utilisent que ce worktree et sont fermés dans `finally` ; aucun autre projet n’est arrêté.

Avant la libération des scènes, une cohorte libre passe 12/12, GPU 0–18 % (`tmp_c49f4681`). Une cohorte partagée passe 11 fois puis échoue à la création de la dernière page de l’herbier : `browser.newPage: Target page/context/browser closed`, GPU 91 %, charge système 247 (`tmp_ed58d261`). L’herbier repasse seul, sans changement, avec journal du navigateur (`tmp_45534dd6`). Un essai de 30 fermetures/ouvertures de pages passe aussi (`tmp_24f52511`). Ni une fermeture automatique du dernier onglet ni une panne précise de Chrome n’est établie. Ce rouge n’est pas présenté comme une reproduction du timeout de chargement.

Les six rouges décrits dans le plan 019 sont datés du 1er novembre (`b09af26`), avant le correctif de précompilation `be515ec` du 9 novembre. Ce dernier vise les pipelines créés pendant la marche, et ne documente pas une correction du timeout de deuxième page. La différence de révision empêche d’attribuer les résultats actuels à une cause historique sans son rapport détaillé.

## Qualification du code final

TypeScript racine et packages, `npm test` **103/103**, tests des gardes et diagnostics **8/8**, syntaxe des quatre recettes : verts (`tmp_ebd6c9ac`).

Premier essai partagé avec libération des scènes : cinq parcours verts, puis le givre échoue dans une marche clavier, **après** les deux premières captures et le chargement réussi (`tmp_3919f613`, GPU 80 %). Rejeu seul du givre : vert, GPU 18 % (`tmp_7f6e6f27`). Le délai et les assertions ne sont pas modifiés ; le rouge reste dans les preuves `artifacts/020/a2/qualif-shared-handoff`.

Les cohortes finales et la suite village sont consignées ci-dessous. La cause du blocage initial reste **non établie** : aucun correctif du chargement de l’application n’est revendiqué.

Campagne finale sans charge ajoutée : **12/12 vertes**, trois passages complets (`tmp_81298a43`, `artifacts/020/a2/qualif-free-handoff`). GPU initiaux par passage (onglets, givre, mobilier, herbier) : **0/21/10/30**, **9/0/0/0**, **7/8/0/0 %**. Le premier herbier démarre exactement à 30 % : la qualification stricte de trois campagnes intégralement sous 30 % reste **non mesurée**, malgré les trois passages fonctionnels verts. Les deux derniers passages sont entièrement sous le seuil.

Campagne finale partagée : **12/12 vertes**, trois passages complets, chaque recette démarrant au-dessus de 30 % (`tmp_1fc72709`, `artifacts/020/a2/qualif-shared-final`). GPU initiaux par passage (onglets, givre, mobilier, herbier) : **77/72/70/69**, **69/69/70/66**, **69/69/68/67 %**. Le Chrome de charge est fermé après la dernière recette. Les rapports des visites indiquent une seule page pendant le partage ; celui des onglets en indique deux pendant le conflit de sauvegarde.

Captures du code final regardées : onglet rechargé et réglages conservés, carnet givre à 320 px, cachet dans le contexte neuf et banc partagé. Aucun changement visuel du produit n’est revendiqué.

Cas minimal final à deux pages : vert, GPU de 75 % avant le deuxième chargement. Suite village finale : **22/22 vertes au premier essai**, GPU initiaux de 0 à 18 % (`tmp_31d16745`, `artifacts/020/a2/loading-final`, `artifacts/020/a2/village-final`, 1 005 s au total). Captures finales des habitants de jour et de nuit regardées.

Bilan : trois passages partagés établis ; trois passages fonctionnels sans charge ajoutée établis, dont deux intégralement sous 30 %. La séquence stricte de trois campagnes libres reste non mesurée. **La cause du timeout historique reste non établie** ; A2 reste partiel sur ce point. Les modifications suppriment des scènes concurrentes inutiles et rendent un prochain timeout exploitable sans le dissimuler.


## Suite après la campagne A4 d’Opus

Le message d’Opus porte sur deux erreurs **après** le chargement, distinctes du timeout historique `#status[hidden]` : une dérive pendant le test manette, et une invite « Ramasser » absente après un dépôt depuis les poches. Les rapports originaux ont été retrouvés via le job Portly `tmp_6e2edefb`, sans lire ni modifier le checkout d’Opus ; une copie est sous `artifacts/020/a2-suite/opus-reports`. A4 est testé dans une extraction figée à **2a8e393**, sur un serveur temporaire propre. Le serveur 5273 n’est pas touché.

### Manette : collision dans le trajet du test

Le rapport rouge original donne un déplacement vers l’est de **19,2 cm**, avec **7 cm** de dérive vers le nord. Ce n’est donc pas une absence de déplacement. La pose avant ce déplacement est `x=-1,99, z=0,043`.

Rejouer cette pose dans une page neuve, sans la marche préalable vers le nord, reproduit la même assertion : **21,8 cm vers l’est, 6,5 cm de dérive** (`tmp_58b7bd8f`). Retirer aussi le glissement de vue laisse le test rouge : **22 cm vers l’est, 6,5 cm de dérive** (`tmp_93ce84e5`). Aucun budget ni seuil n’est changé dans ces contre-exemples.

Le segment traverse le tronc **`island:trunk-tree-15-26`**, centré en `(-1,855 ; 0,05)`, rayon de 3,11 cm (`tmp_feeb1ca2`, puis `tmp_407ed4f8`). Le personnage est dévié en le contournant. La durée de marche au nord place le départ de la seconde branche plus ou moins près de ce tronc ; cela rend le test sensible à la cadence alors qu’il veut seulement vérifier l’orientation de la caméra.

`review-gamepad.mjs` choisit maintenant le départ `(-2,35 ; 1,71)` et vérifie, avec **8 cm de dégagement**, un carré de **50 × 50 cm** couvrant les deux branches. Les durées, le glissement de vue, les assertions de direction (`>8 cm`, dérive `<5 cm`) et les contrôles Y/X/B restent identiques. Un premier point trop proche du tronc a été refusé par cette nouvelle garde (`tmp_e2ab1530`) ; le point final est validé sur la grille exacte, sans réduire le dégagement ni les assertions.

Sur la même copie A4 et **avec son helper original**, la recette corrigée passe **trois fois**, avec **3 mm** de dérive (`tmp_473fcce8`). Cette preuve ne dépend pas du `bringToFront` ajouté dans le helper Codex. Les captures du personnage dans la zone libre ont été regardées.

### Clavier et jeu : diagnostic ouvert

La copie A4, toujours avec son helper original, passe trois enchaînements complets `island → gamepad → village-ergonomie → village-keyboard → game` : **15/15 verts** (`tmp_34191412`, 605 s). Les traces enregistrent les événements clavier/pointeur, le focus DOM, la visibilité et l’état du joueur. Un premier harnais avait une erreur de syntaxe et n’avait lancé aucune recette ; il n’est pas compté comme une reproduction.

Un cas réduit place le personnage près de la dernière position du clavier rouge, lui fait parcourir les dernières branches puis poser et reprendre une dragée, par les poches et les vraies touches : **20/20 cycles verts** (`tmp_dff0947c`). Il ne reproduit pas l’attente bloquée. Aucune cause n’est donc attribuée à cet échec, ni à l’échec voisin de `game` ; aucune interaction de produit n’est modifiée sur une hypothèse de focus.

### Preuves automatiques sur les prochains échecs

Le helper ne relevait l’état de page que pour les timeouts de chargement. `review-failure.mjs` le fait maintenant aussi pour une assertion ou une attente **après** le chargement : GPU au moment de l’échec, document et propriétaire du focus, statut, mode, pause, texte de l’invite, état du canvas avant/après 250 ms, animation observée et capture. Les relevés de page sont bornés à 2 s et les captures à 5 s, en parallèle entre pages ; une erreur de diagnostic ne remplace pas l’erreur de la recette. Les succès n’ont aucun délai supplémentaire.

Il s’agit d’observer l’activité de la page, sans calcul ni budget de cadence. Chrome/Playwright peut émuler le focus : les champs DOM ne prouvent pas à eux seuls le focus natif de la fenêtre macOS.

Le contre-exemple manette connu a été rejoué avec ce helper sur le serveur Codex : il reste **rouge**, avec le même déplacement fautif. Le rapport conserve l’erreur, une capture, le mode `explore`, `paused=0`, une animation observée et une simulation passant de **4,035 à 4,288 s** (`tmp_091b6b82`). Le diagnostic distingue ainsi cette collision d’une page arrêtée. Deux tests supplémentaires conservent l’identité de l’erreur quand l’inspection ne répond pas ou que la capture échoue.

Types racine/packages, **103/103 tests CPU et 10/10 tests de gardes et diagnostics verts** (`tmp_22be94df`). Relecture croisée de cette suite : **non relu**. Les enchaînements finaux du worktree et la suite village sont consignés ci-dessous.

Validation finale du worktree (`tmp_6c00356f`, 1 119 s) : **trois enchaînements île → manette verts**, GPU de **99, 50 et 38 %** avant la manette ; déplacements vers l’est de **27,8 / 28 / 28,4 cm**, dérive de **2 / 3 / 3 mm**. Puis **22/22 recettes village vertes au premier essai**, GPU initiaux de **0 à 99 %**, `village-keyboard` comprise. Captures finales des poches à la manette, du dépôt/reprise au clavier et du contre-exemple avec sa capture d’échec regardées. Aucun délai ni aucune assertion d’interaction n’est affaibli.

Les deux serveurs temporaires de la copie A4 (5275 puis 5276) sont arrêtés. Le changement de port suit la réservation temporaire conservée par Portly après l’arrêt de 5275 ; la tentative vers ce serveur arrêté n’est pas comptée comme un résultat de l’application. Le serveur du worktree demeure sur **5274**. **La cause manette est établie ; l’ancien timeout de chargement et l’échec intermittent « Ramasser » restent ouverts.** Les relectures A4 sont dans les trois fichiers `a4-lot{8,9,10}-relecture-codex.md` (commit `d023ddf`).
