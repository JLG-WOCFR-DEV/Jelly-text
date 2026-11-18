# Suites de la relecture de C1, C2, C4 et de la roue

15 novembre 2026. Auteur : Codex, branche `codex/020-suites-vague2`. Base `5229317` sur `opus/020-relecture-codex-vague2` : elle contient la relecture `e65bbad`, son test d'icônes et la correction des observations C5. Les commits de relecture C5 de Codex sont repris explicitement par cherry-pick ; le conflit du seul État est résolu en conservant les quatre avis favorables d'Opus **et** la réponse C5. Aucun push ni fusion. Portly du seul worktree Codex, port 5274.

## Suite donnée aux six P3

| P3 | Suite |
| --- | --- |
| Couverture du catalogue par les images | **Traité par Opus**, conservé : `verify-item-icons`, 317 assertions, tourne dans `npm test`. Les images ne sont pas régénérées dans ce lot. |
| Pavé visible à travers les poches | **Corrigé** : la surface des panneaux est opaque, même ivoire `#faf7f0`. Ni les contrôles ni leurs événements ne sont masqués globalement ; ils restent inertes pendant le menu et redeviennent utilisables après fermeture. |
| Navigation non testable sous Node | **Corrigé** : calculs et automate d'entrée déplacés dans `controls.ts`, déjà importable sans portrait ni bundler. `panelGamepad` accepte un lecteur d'instantané et une horloge pour les tests. Les composants réexportent les fonctions ; le comportement de leurs appels demeure. Le nouveau test CPU est inscrit dans `npm test`. |
| Bulle sur le bandeau | **Laissé signalé**. La demande autorise à laisser ces P3. Réserver davantage de hauteur au bandeau sur 320 px peut imposer une bulle sous le voisin, au-dessus du joueur ; C7 doit réduire ce bandeau. Ce lot ne change pas la disposition de C4 et n'ouvre pas C7. |
| Cinquième outil sans place | **Corrigé** : la disposition découle du catalogue. Les quatre bras actuels sont conservés ; les outils supplémentaires occupent les coins puis de nouvelles rangées. Une position absente n'est plus déréférencée dans la navigation. Le catalogue complet est fourni pour garder les trous des outils non possédés. Aucun outil n'est ajouté au contenu. |
| O absent de l'aide de marche | **Corrigé** : l'aide clavier du jeu indique « O outils », dans le vocabulaire de « E agir · I poches ». Le texte du stick tactile conserve ses consignes de geste. |

## Périmètre

Changements dans `src/ui/`, la recette `review-village-pockets`, le nouveau `review-menu-input.test.mjs` et cette documentation. **Unique fichier hors zone : `scripts/tests.json`**, pour inscrire le test. La garde d'architecture ne change pas : `controls.ts` est déjà autorisé et aucun module d'atelier n'entre dans le jeu. `src/runtime/village-session.ts`, les règles de simulation et le rendu d'Opus ne sont pas modifiés par ce lot.

La sonde de relecture C5, sous `docs/verification/020/`, restitue maintenant le résultat de la méthode qu'elle instrumente : `JellyVoice.play` renvoie un booléen depuis `5229317`. Sans cette restitution, une instrumentation pourrait fausser le nouveau compteur des sons réellement partis. Le code produit de C5 reste celui d'Opus.

## Preuves

- **Avant correction**, deux contrôles rouges conservés : CPU `tmp_0723f342` (fonction de navigation non importable par le point d'entrée sans images), puis poches `tmp_d441509e`, GPU 98 %. La recette mesure `rgba(250, 247, 240, 0.96)`, une aide sans O, et le `TypeError` du cinquième identifiant. Les trois booléens sont faux ; il ne s'agit pas d'un timeout sous charge. Rapports et journaux dans `artifacts/020/suites-vague2/*-before`.
- **Types ×2, 124 tests CPU, build/dist198 verts**, `tmp_3c297b0e`, 239 s. Les 115 tests de `npm test` incluent le nouveau test de navigation et le test d'icônes d'Opus ; floor 1, shapes 1 et basin 7 complètent le passage. Le test couvre les bords des vingt cases, l'admission au neutre de la manette, zone morte, répétitions 350/160 ms, priorité de la croix, déconnexion et contrôleur standard, roue vide, outils absents, cinquième outil et treize cellules distinctes.
- **Quatre ciblées vertes**, `tmp_c0bb8b92`, 176 s : poches 42,842 s (GPU 96 %), roue 27,243 s (88 %), dialogue 54,386 s (92 %), contrôle du son 27,317 s (93 %). Aucun échec JS ou de rendu. Les trois booléens de la recette des poches sont désormais vrais : fond `rgb(250, 247, 240)`, aide avec O, navigation avec un cinquième identifiant synthétique sans exception. Les assertions C2 de grille, focus, clavier/Espace, don, pose, manette et doigt sont conservées.
- **Neuf PNG natifs regardés** : poches, roue et dialogue à 1440×900, 390×844 et 320×740. Le pavé ne transparaît plus sous les panneaux, les quatre places de la roue et les contours de focus sont conservés. Le cinquième outil est un cas de calcul/navigation, pas un nouvel outil rendu dans ces captures.
- Finition fraîche : **ship** au périmètre des quatre P3, sans correction supplémentaire, `artifacts/020/suites-vague2/finish-review.md`. Détecteur exécuté une fois, avis sur les anciens rôles CSS conservés sans modification de DESIGN ou des tokens globaux. Vérification documentaire terminée (`design-documentation-review.md`), fichiers globaux préservés.

## Qualification complète partielle : deux recettes restent rouges

Le passage `--set village` finit à **28/30**, `tmp_b612a51f`, 1 935 s. Les poches, la roue, le dialogue et toutes les autres recettes passent. Aucun message d'erreur JS ou de rendu ; les deux rouges sont une assertion et un délai de chargement. GPU du lanceur et des recettes de 0 à 100 %, relevés conservés séparément dans les [résultats consolidés](suites-vague2-resultats-codex.json).

Les deux recettes sont rejouées **seules et successivement**, sur le même code, sans assouplir d'assertion (`tmp_ee958716`) :

| Recette | Passage complet | Rejeu isolé |
| --- | --- | --- |
| `game-camera` | Rouge, GPU 92 % : au dernier relevé de plage, le joueur est visible (`seen = 1`), mais `island-land` porte encore le masque, alors que l'assertion exige un décor sans masque. | **Encore rouge**, 144,462 s, GPU 99 %, même assertion. Ville 6/6 étapes et île 4/4, **100 % des échantillons visibles** dans les deux passages. La cause du masque sur la plage n'est pas établie ici. |
| `village-tabs` | Rouge : 90 s sur `#status[hidden]`, page visible, état « Initialisation WebGPU… » ; GPU initial 83 %, 99 % au timeout. | **Encore rouge**, 109,836 s, GPU 99 % : même attente de 90 s, page visible, cette fois « Compilation du matériau… », moteur WebGPU créé. Ce symptôme de chargement reste dans le dossier A2 ouvert. |

Les rapports initiaux et les deux replays sont conservés ; aucun résultat rouge n'est remplacé par un succès. Les corrections P3 choisies passent leurs contrôles ciblés, mais **cette branche n'est pas qualifiée par un passage village entièrement vert**. Le code de rendu et la recette caméra sont inchangés par ce lot. Aucune causalité entre les modifications UI et le contrôle de plage n'est affirmée.

La correction C5 héritée est également exercée : `verify-voice` a 342 assertions, le plafond accentué est à 0,06 ; le dialogue expose séparément les demandes et les départs (21 demandes, 20 départs depuis l'ouverture dans cette ciblée). L'écoute des voix n'est toujours pas qualifiée.

## Limites

Le P3 du bandeau reste ouvert. Lecteur d'écran du système, manette physique, écoute et cadence en jeu courbé restent non mesurés. Le changement d'outil pendant une ligne de pêche, signalé par Opus hors des six remarques, n'est pas ajouté à ce lot. Les avis favorables d'Opus portent sur les lots initiaux ; ces suites attendent leur relecture croisée.

## Réponse de Codex Sol à Astra, 18 novembre

Relecture de `fb0b432` sur `astra/020-relecture-suites-vague2` (`eb8a2db`). Le témoin du filet seul retrouve le défaut (`tmp_ead69e3f`). Appelé avec trois arguments depuis les mains vides, `wheelNext` place le filet en haut et renvoie `empty` à droite. Le point d’entrée `tool-wheel.ts` reprend maintenant par défaut les emplacements du catalogue qui sert à dessiner la roue. La fonction pure de `controls.ts` reçoit toujours le catalogue explicitement, comme lors de la navigation en jeu. Les identifiants supplémentaires continuent de recevoir un emplacement.

Les contrôles TypeScript racine et packages, les **115 tests CPU**, `village-pockets` et `village-tool-wheel` passent (`tmp_632db695`). Le test navigateur appelle `tool-wheel.ts` avec le filet seul et obtient `net` à droite et `empty` en haut. Le contrôle du cinquième outil reste vert. GPU 10 et 9 % pour les deux ciblées, zéro erreur JavaScript ou de rendu. Les captures 320 px des poches et de la roue ont été regardées.

Le P3 du bandeau a été traité sur la branche C7. Sa qualification du dialogue à 320 px est consignée dans `docs/verification/020/c7-relecture.md` sur `codex/020-c7` (`34c1304`).

**Passage `--set village`, 29/30 au premier essai** (`tmp_226027e9`, GPU 10–82 %, zéro erreur JS ou de rendu). `village-tabs` est verte à 34,2 s. La caméra reste rouge au premier passage à 80 % de GPU. Sur la plage, le joueur est considéré en pleine visibilité mais le terrain `island-land` porte encore la découpe, visible sur la capture. Rejouée seule (`tmp_c939b965`, GPU 63 %), elle passe avec quatre arrêts sur quatre sur l’île, pleine visibilité et aucun maillage masqué sur la plage. Le rouge et le rejeu sont conservés sous `artifacts/020/suites-vague2-astra/`. Cadence, manette physique et lecteur d’écran système non mesurés.
