# C3, la roue — note de relecture

Auteur : Codex, sur la règle d'Opus (`da2ac60`). Branche `codex/020-c3-roue`, partie de `opus/020-c3` (`56efd24`), avec C1, les relectures, C2 et C4 repris explicitement par cherry-pick. Portly du worktree sur 5274 ; aucun push ni merge.

La roue propose les outils réellement présents et les mains vides au centre. O ou le bouton Outils l'ouvre au clavier et au doigt ; LB l'ouvre à la manette. Les flèches, la croix et le stick parcourent les places occupées ; Entrée, E, A ou le doigt choisissent. Échap et B ferment sans changer la main. Le focus revient au déclencheur et la marche reste arrêtée pendant le choix. LB ne remplace pas un autre dialogue ouvert.

Les portraits sont ceux de C1 ; les usages restants et l'outil tenu sont nommés. Le choix appelle le contrat existant de la session ; il ne lance aucun geste et ne remet pas l'usure à zéro. L'invite d'action porte l'image de l'outil auquel le geste se rapporte : notamment la canne proposée avec « Prendre », puis avec « Pêcher » une fois en main. Les règles de choix d'Opus sont conservées.

`review-village-hand` prend désormais les outils par la vraie roue. Le crochet d'écriture `dataset.holdTool` est retiré. `swingTool` reste une sonde de pose explicitement limitée au développement ; les vrais gestes sont toujours vérifiés dans les recettes d'activités. Les champs de lecture demeurent pour les rapports.

## Périmètre

`src/ui/tool-wheel.ts`/CSS, `village.ts`, `village-session.ts`, recettes de roue, de main et d'activités, jeu village porté à 30 recettes. Unique fichier hors zone : `scripts/verify-architecture.mjs`, autorisation précise du module de la roue ; l'éditeur et la factory C1 restent interdits dans le graphe du jeu. Aucun changement des règles ni du rendu d'Opus.

## Vérifications

Types ×2, **121 entrées CPU** (112 de `npm test`, une floor, une shapes et sept basin), build et `verify-dist` (198 assets) verts, `tmp_43ac132f`, 38 s, journal complet `artifacts/020/c3-roue/cpu.log`.

Trois ciblées vertes au premier essai (`tmp_befbdba2`, 63 s) : roue native (13,542 s, GPU 0 %), main (19,078 s, GPU 60 %), activités (17,998 s, GPU 56 %). Aucun échec JS/rendu. Roue : cinq boutons dont les mains vides, focus sur l'outil tenu, navigation spatiale/Home, choix réel de la canne sans pêche ni geste, rechargement et usure 29/30 conservée, rangement mains vides ; LB et croix/A/B simulés ; LB ne remplace pas les poches ouvertes. Au doigt à 320 px, l'arrosoir absent n'est pas proposé, les cibles mesurées font au moins 82 × 102 px et restent dans le viewport ; pelle puis mains vides sont sauvegardées. L'arbre d'accessibilité nomme l'outil, ses usages restants et celui qui est en main.

Les trois PNG natifs 1440×900, 390×844 et 320×740 ont été regardés. La roue a été rejouée dans `targeted-wheel-2` pour prendre une capture stable après le surlignage tactile transitoire du navigateur, sans changement de produit ni retrait d'assertion (`tmp_b516e144`, roue puis détecteur unique ; recette 13,620 s, GPU 56 %). Les captures d'activités montrent l'image de la canne avec « Prendre », filet toujours porté, puis « Pêcher » après la prise en main. Les contrôles d'origine — pêche ratée/réussie, insecte, fossile, coquillage, trésor — sont conservés. La recette de main choisit les quatre outils par la roue, vérifie rechargement et mouvement réduit ; seule la pose de geste utilise la sonde DEV déclarée.

Préparation : une fixture isolée de pêche ne trouvait pas de rive praticable et a été abandonnée avant toute recette du produit. Les assertions de l'invite sont ajoutées à la rive déjà utilisée par la recette d'activités, sans en changer le parcours ni ses critères.

Relecture fraîche de finition : **ship**, aucun correctif demandé (`artifacts/020/c3-roue/finish-review.md`). La vérification documentaire conserve le système existant (`design-documentation-review.md`) ; les trois avis du détecteur sur l'ancien DESIGN (rayon 12 px, rôles 11 px) restent consultables, sans réécriture globale.

**Passage complet : 30/30 vertes au premier essai**, `tmp_579d3742`, 1 178 s, dans `artifacts/020/c3-roue/village-final/`. Zéro erreur JS et zéro erreur de rendu. GPU du lanceur 44–81 %, des recettes 0 % : les deux relevés sont conservés séparément. Aucun rouge à rejouer. Les activités, le verger, le jardin, la main et la roue restent verts après leur enchaînement avec les autres recettes. [Résultats consolidés](c3-roue-resultats-codex.json).

Aucun hook d'écriture ne change la main dans la recette de roue. Manette matérielle, lecteur d'écran physique et cadence avec courbure active ne sont pas mesurés ici.

Relecture Opus attendue.
