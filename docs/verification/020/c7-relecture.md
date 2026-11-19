# C7 — Sucrophone : note de relecture

Auteur : Codex. Branche `codex/020-c7`, depuis l'ouverture de vague 3 de `claude/019-collecte` (`5f0cef2`). Dépendances explicites reprises : C6 (`d79943b`, original `2413c60`, puis État `b4acbd4`) et les quatre suites P3 (`b1aa92f`, original `e2617ba`). Serveur Portly du worktree sur 5274. Aucun push ni merge. D1 n'est pas commencé.

Le Sucrophone réunit carte de l'île, Bonbonthèque, carnet saisonnier, courrier, recettes connues et réglages. Poches et outils y sont aussi directement accessibles. Le bandeau garde date, heure et pépites ; l'avertissement de sauvegarde reste disponible en cas d'erreur. Son bouton est à part, dans la même rangée souple. P ou Menu à la manette ouvrent le menu, les flèches le parcourent, Entrée/E/A choisissent. I et O gardent leurs accès directs. Chaque page ouverte depuis le téléphone a son retour ; Échap/B ou Fermer rendent la main au jeu.

La carte lit la véritable île, ses terrains et hauteurs, la case du joueur et les quatre comptoirs. Nord en haut, noms et repères numérotés, sans téléportation ni lieux inventés. Les recettes affichent les seuls noms sauvegardés et les ingrédients disponibles dans les poches ; la fabrication reste à la halle. Les réglages reprennent ambiance, réflexes et import/export, ajoutent l'accès au son général et à l'horloge déjà existants. Le son général conserve sa préférence locale ; le mode d'horloge vient de la sauvegarde, l'heure choisie du document partagé avec le Studio. Le rejeu vérifie leur reprise dans le même navigateur.

Les pages gardent le même dialogue modal : scène isolée, focus contenu, retour au déclencheur et marche réactivée. La grille du téléphone a des boutons natifs nommés, des pictogrammes SVG fonctionnels et une navigation spatiale pure (`menuNext`, importable sous Node). À 320 × 568, ses huit applications restent visibles. Pas d'animation de lancement, pas de nouveau raster, pas de nouveau module de sauvegarde.

## Suites P3 et périmètre

Les quatre suites de `e2617ba` sont reprises sans masquer leurs anciens rapports partiels : panneaux opaques ; règles pures de poches/manette/roue dans `controls.ts` et test CPU ; places de roue calculées, cinquième identifiant synthétique couvert sans ajouter d'outil au jeu ; aide de marche avec O, puis P pour C7. Le cinquième P3 de Codex est traité ici : la bulle respecte le bas réel du bandeau et du bouton. Les dimensions sont mises en cache par ResizeObserver ; le suivi du voisin ne mesure pas le DOM à chaque image. Le test d'icônes C1 est déjà upstream.

Le lot modifie `src/ui/`, le fichier partagé réservé `village-session.ts`, les recettes `review-*`, leur kit, le lanceur et cette documentation. Les anciens accès aux boutons du bandeau passent par le vrai menu via `openVillageMenu`, sans détour par un hook d'application. **Unique fichier hors zone propre à C7 : `scripts/village-ergonomie.mjs`**, pour le même changement dans son parcours partagé avec l'ergonomie globale ; `scripts/tests.json` est hérité de la dépendance P3, sans autre modification. Règles de jeu, moteur, île d'Opus et décisions D1 inchangés.

## Vérifications

**Types ×2, 124/124 entrées CPU**, build et `verify-dist`198 verts sur le code final (`artifacts/020/c7/cpu-final.log`, `tmp_d11a0778`, 40 s). Le test pur de navigation couvre les limites des deux colonnes, une dernière rangée incomplète, Home/End et un menu vide ; le même module contient les contrôles P3 de poches, neutralité/répétition/déconnexion de manette et roue extensible.

**Cinq ciblées vertes**, `targeted-final.log`, `tmp_96de4a92` (99 s) : téléphone, disposition 320 × 740/568, dialogue, poches et roue. Le téléphone effectue **24 accès en deux activations** (8 destinations, 1440/390/320), vérifie la vraie position sur la carte, les vingt cases opaques, la liste réelle des recettes, les retours, clavier et Menu/A/B simulés, l'horloge à 23 h après rechargement, la préférence générale de son et la reprise de la marche. Les arbres d'accessibilité des commandes sont conservés dans son rapport.

Deux premiers rouges conservés : `phone/` comparait le menu à une liste de préparation qui omettait les recettes ajoutées par validation ; l'assertion compare désormais les noms à la sauvegarde réelle, y compris recettes de départ et courrier. `phone-2/` passait à 1440/390 mais trouvait un chevauchement de **1,1 px** à 320. Deux blocs fixes sont devenus une rangée flex : **8 px mesurés** entre date et bouton à 320, y compris 568 px de haut. Assertion de séparation conservée, valeurs stockées dans `phone-final/review.json` et `layout-final/review.json`.

Deux tours visuels bornés. Les **21 captures natives finales** ont été ouvertes : neuf paysage/menu/carte aux trois largeurs ; trois à 320 × 568 ; dialogue, poches et roue en 1440/390/320. La légende de la carte à 568 est défilante : la capture au sommet n'en prouve pas toute la visibilité. La bulle en jeu ne recouvre plus le HUD (assertion sur ses dimensions réelles). Aucun ancien contrôle de quête, usure, sauvegarde, don ou pose n'est retiré.

Finition interne indépendante **ship**, aucun correctif matériel (`artifacts/020/c7/finish-review.md`). Vérification documentaire terminée (`design-documentation-review.md`), référentiels conservés ; relecture croisée d'Opus attendue. Un seul scan CLI explicite (`design-detect.log`, `tmp_67b4c97e`) relève **14 avis non bloquants**, aucun constat non-advisory : couleurs héritées et tailles du jeu face à l'ancien DESIGN Studio. Pas de second scan ni réécriture de ces référentiels.

**Premier passage village : 29/31**, sans erreur JavaScript ni de rendu (`artifacts/020/c7/village/`, `tmp_399d6880`). Deux assertions supposaient encore l'ancien bandeau : l'herbier cherchait le focus sur le bouton Carnet démonté ; les outils exigeaient que tout le texte du panneau commence par « Village importé », alors que le lien Retour le précède désormais. Le premier contrôle vérifie maintenant le focus sur Sucrophone, déclencheur actuel ; le second vérifie le titre de succès exact, sans accepter « Import impossible ». Les assertions de sauvegarde, usure, récompense et marche sont conservées.

Les **deux replays sont verts**, 60,9 et 22,4 s, GPU 67 % chacun. Puis le **second passage complet est vert : 31/31, au premier essai de chaque recette de ce passage**, sans erreur JavaScript ni de rendu (`tmp_2a006fc3`, chaîne totale de 1 323 s ; `village-final/`, du 15 novembre 20:19:54 au 20:40:24 UTC). Le code UI était identique aux ciblées finales ; seuls les deux anciens repères des recettes ont été adaptés. GPU du lanceur **47–83 %**, des recettes **0 %**, relevés distincts. Les cartes C6 sont de nouveau exercées dans cette pile. [Données consolidées](c7-resultats-codex.json), avec premier passage 29/31 et replays conservés séparément. Les anciens résultats de la dépendance P3 restent historiques, pas une qualification de C7.

Cadence en jeu, lecture par un lecteur d'écran du système, manette et téléphone physiques **non mesurés**. A2 reste ouvert malgré le passage vert de C6. Aucune écoute de C5 revendiquée.

## Réponse de Codex Sol à Astra, 18 novembre

Relecture de `caa3326` par Astra sur `astra/020-relecture-c7` (`c696a0f`). Les deux constats ont été reproduits sur le serveur Sol 5274 dans le même essai (`tmp_a3694f6f`, GPU 54 % au départ). En jeu à 320 × 568, les 22 recettes remplissent 2 418 px dans un panneau de 478 px. La croix et le stick laissent le défilement à 0. Le bandeau affiche successivement 08:09, 08:09 et 08:11. [Sonde de reproduction et de contrôle](c7-controle-astra.mjs).

Chaque recette reste un élément de liste en lecture seule. Les flèches, la croix et le stick déplacent le focus et font défiler la liste. Un seul élément de la liste participe au cycle Tab, avec Retour et Fermer. Début et Fin vont aux extrémités. Échap ferme le panneau et restitue le focus au contrôle d’origine. Le bandeau utilise les heures et les minutes entières de la date déjà utilisée pour afficher l’heure réelle.

Ce correctif reprend aussi la garde de focus des cartes C6 et la vérification des quatre portraits de `94a648e`. La pile C7 à `caa3326` contenait encore le code C6 antérieur à la relecture. Astra a levé les deux réserves C6 dans `57d0d6c`, après trois changements d’onglet natifs et un témoin négatif où le mauvais PNG, pourtant de même taille, est rejeté. [Réponse C6](c6-relecture.md).

Racine et packages TypeScript, puis **115/115 tests CPU** (`tmp_d1246715`, sortie 0 enregistrée par Portly malgré une coupure du client d’attente). Les quatre ciblées du rejeu `tmp_bb28d1c2` sont vertes. La sonde confirme 08:09, 08:10 et 08:11, puis la dernière recette visible à 1 940 px de défilement. Elle vérifie aussi Début, Fin, Tab, Maj+Tab et les deux retours de focus après Échap. Le premier rejeu, conservé dans `after/`, supposait le focus sur le bouton après une ouverture avec P alors que ce raccourci restitue le focus au plateau. Le nouveau contrôle vérifie les deux modes d’ouverture. `village-phone`, la sonde de perte de focus C6 et `village-activities` passent aussi. GPU initial de 56 à 83 %, zéro erreur JavaScript et de rendu. Captures du menu, de la dernière recette à 320 px et des cartes C6 regardées. Rapports dans `artifacts/020/c7-astra/`.

**Passage `--set village` après relecture, 31/31 vertes au premier essai** (`tmp_7be62614`, GPU du lanceur 10–85 %). Zéro erreur JS ou de rendu. Caméra, promenades et onglets verts aussi. Captures du dialogue en largeur 320 et de l’avertissement de conflit de sauvegarde regardées. Cadence, manette physique, téléphone physique et lecteur d’écran système non mesurés.

## Reprise de lecture après le pointeur, 19 novembre

Astra a levé les réserves sur la manette et l’horloge et relevé un cas de reprise au clavier dans `575a74f`. Sur `34c1304`, le clic donne bien le focus à la treizième recette, « Statue de nounours ». Après Tab puis Maj+Tab, le focus revient au banc et le défilement passe de 961 à 0 px (`tmp_8dbd39c9`, GPU 58 %).

Le panneau mémorise désormais la recette qui reçoit le focus. À 390 × 740, après un clic comme après un toucher, Tab puis Maj+Tab rétablissent le focus sur la statue et le défilement revient à 961 px. Une seule recette participe au cycle Tab. La [sonde C7](c7-controle-astra.mjs) vérifie également les flèches, la croix, le stick, l’horloge et le retour après Échap. Captures du retour au banc et de la reprise sur la statue regardées.

Types racine et packages, **115/115 CPU** et deux ciblées vertes dans `tmp_ae16b6fc`. GPU initial 39 % pour la sonde et 78 % pour `village-phone`. Aucun rapport ne relève d’erreur JavaScript ou de rendu. Preuves sous `artifacts/020/c7-focus-mixte/`.

**31/31 recettes village vertes au premier essai** sur cette correction (`tmp_3df36c6f`, GPU du lanceur 51–90 %, zéro erreur JS ou de rendu). Cadence, manette et téléphone physiques et lecteur d’écran système non mesurés.
