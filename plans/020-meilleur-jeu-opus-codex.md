# 020 — Un meilleur jeu, plus près d'Animal Crossing : plan d'exécution pour Opus et Codex

10 novembre 2026. Demande du propriétaire : « écris un plan d'amélioration qu'Opus et Codex exécuteront pour en faire un meilleur jeu, plus proche d'Animal Crossing ».

État lu : branche `claude/019-collecte` à `be515ec` (Three r188 en développement, phase 3 du plan 019 livrée jusqu'au lot 7). Le constat vient de captures du jeu sur `/apps/game/` et des recettes du 9 novembre, pas d'une nouvelle mesure de performance.

Ce plan ne remplace pas le [plan 019](019-bonbon-crossing-architecture.md). Le 019 fixe l'architecture et la liste des systèmes. Le 020 dit **dans quel ordre** les livrer pour que le joueur sente la différence, **qui** fait quoi entre Opus et Codex, et **comment** ils travaillent sans se gêner.

## En bref

1. **Les systèmes avancent plus vite que le ressenti.** On peut pêcher 34 poissons, donner au musée et secouer des arbres, mais l'écran ne ressemble pas encore à un jeu : caméra masquée par les toits, panneaux en listes, dialogue en fenêtre, joueur sans outil en main, aucun premier jour.
2. **L'ordre change : le regard et les mains d'abord.** Caméra, sol de l'île, poches, dialogue et outil en main passent avant la maison et les voisins. Chaque système déjà livré en profite aussitôt.
3. **Deux agents, deux zones.** Opus prend le rendu, la caméra, la simulation et la sauvegarde. Codex prend l'interface, le contenu, les dialogues et les recettes. Chacun relit le lot de l'autre avant le commit.
4. **Un préalable court : des recettes fiables.** Six recettes du village sont rouges dès que le GPU de la machine est partagé. Tant que c'est vrai, aucun des deux agents ne peut prouver qu'un lot est bon.
5. **On reprend les conventions du genre, pas le jeu de Nintendo.** Ni personnages, ni noms, ni musiques, ni interface copiés. La signature reste la gelée, les lettres et la confiserie.

## 1. Constat : ce que le joueur voit aujourd'hui

| # | Ce qu'on voit | Dans un jeu du genre | Preuve |
| --- | --- | --- | --- |
| 1 | La caméra du jeu est basse et proche. Un arbre ou un toit cache entièrement le joueur. | Vue plongeante stable ; ce qui masque le joueur s'efface. | Recette `game`, capture `02-poches-en-jeu` : le joueur est derrière une canopée. |
| 2 | L'île hors de la ville est un aplat beige. La mer est floue, sans écume ni horizon. Les arbres ne semblent pas toucher le sol. | Herbe à motifs qui change avec la saison, rivage vivant, ombres de contact. | Recette `island`, capture `02-plage`. |
| 3 | Les poches sont une liste : un bouton « Fermer » en tête, une lettre à la place de l'image, « Jeter ». | Grille d'objets illustrés, action au choix sur l'objet. | Capture `02-poches-en-jeu`. |
| 4 | Parler ouvre une fenêtre avec des boutons. Le texte arrive d'un coup, sans voix. | Bulle au-dessus du voisin, texte qui s'écrit, voix babillée, choix sous la bulle. | Recette `village-dialogue`, capture `02-demande`. |
| 5 | Le joueur est un fantôme bleu. Il n'a rien en main : la canne, le filet et la pelle sont des objets des poches. | Avatar choisi ; l'outil tenu décide de l'action. | Toutes les captures. |
| 6 | Le jeu commence au milieu de la place, sans titre, sans nom, sans but. | Un premier jour guidé, puis des objectifs quotidiens. | Capture `01-jeu-au-lancement`. |
| 7 | Dix habitants ont cinq répliques chacun (`villagers.json`). | Des dizaines de répliques par caractère, des souvenirs. | Compte du 10 novembre. |
| 8 | Pas de musique ; une ambiance de synthèse. | Une musique par heure, des sons de pas par sol. | `src/services/village-ambience.ts`. |
| 9 | Aucun intérieur : ni maison, ni salles de musée. | La maison est le cœur du jeu. | Plan 019, phase 4 non commencée. |

Ce qui est déjà solide et ne doit pas régresser : la matière gelée, la logique pure et testée de `packages/sim`, la sauvegarde par modules, l'accessibilité au clavier, les dix habitants dehors sous 20 ms de p95 sur le Mac de référence (17,7 ms à l'audit du 28 octobre).

## 2. Règles d'exécution, pour les deux agents

Ces règles complètent `AGENTS.md`. Elles valent pour chaque session, Opus ou Codex.

1. **Commencer par lire** `AGENTS.md`, la section [État](#état) de ce plan, puis `git log --oneline -10` et `git status`. Un travail non commité d'une autre session ne se touche pas : on demande au propriétaire.
2. **Un lot, une branche, un commit.** Branche `opus/020-<lot>` ou `codex/020-<lot>`, partie de `claude/019-collecte`, qui sert de branche d'intégration tant qu'elle n'est pas fusionnée dans `codex/grok-g10-a11y`. Un commit pour le lot, puis un commit qui remplit sa ligne dans [État](#état). Message en français. Ne jamais pousser ni fusionner sans demande du propriétaire.
3. **Ne modifier que sa zone** (section 3). Un lot qui doit toucher la zone de l'autre le dit dans sa ligne d'état et attend sa relecture.
4. **Prouver avant de commiter.** Dans cet ordre :
   - `npx tsc --noEmit -p .` et `npx tsc --noEmit -p packages` ;
   - `npm test` par Portly (`job_id="$(portly temp 'npm test' --path "$PWD" --timeout 30m)"` puis `portly wait "$job_id"`) ;
   - la recette du lot, puis `node scripts/run-recettes.mjs http://127.0.0.1:5273/ --set village --out <dossier>` ;
   - regarder les captures, pas seulement les codes de sortie.
5. **Vérifier la machine avant une mesure.** Une mesure de cadence (`village-performance`, `scripts/measure-render.mjs`) ne se lance que si `ioreg -r -d 1 -w 0 -c IOAccelerator` montre un GPU sous 30 % ; sinon elle est « non mesurée ». Les recettes fonctionnelles tournent même GPU occupé : elles notent le niveau du GPU et la charge dans leur rapport, et un échec sous forte charge se rejoue seul avant de conclure. Ne pas arrêter les travaux des autres projets. Ne pas modifier le code servi pendant qu'une recette tourne. *Règle corrigée le 10 novembre : la première version arrêtait toute recette au-dessus de 30 %, ce qui contredisait la sortie d'A1 et bloquait les deux agents sur une machine partagée.*
6. **Relecture croisée.** Avant le commit, l'auteur écrit dans `docs/verification/020/<lot>-relecture.md` ce qu'il a changé et ce qu'il a vérifié. L'autre agent relit, répond dans le même fichier, et l'auteur corrige. Sans relecteur disponible, le lot est commité avec la mention « non relu » dans sa ligne d'état.
7. **Dire ce qui est vrai.** Une recette rouge reste rouge dans la ligne d'état, avec sa cause si elle est connue. Un critère de sortie non mesuré est écrit « non mesuré ». On n'affaiblit pas une assertion pour passer au vert.
8. **S'arrêter et demander** quand un lot exige une décision de la section 6, quand il casse une sauvegarde existante, ou quand il dépasse sa zone de plus d'un fichier.

Le 1er novembre, une session Codex lancée avec un brief rangé hors du dépôt n'a rien livré et n'a laissé aucune trace. D'où les règles 1 et 2 : le brief est ce fichier, et l'état s'écrit dans le dépôt.

## 3. Qui fait quoi

| | Opus | Codex |
| --- | --- | --- |
| **Zone** | `src/graphics/`, `src/physics/`, `src/engines/`, `src/sdf/`, `src/runtime.ts`, `src/runtime/` (sauf `village-session.ts`, partagé), `packages/sim/`, `packages/world/`, `packages/save/` | `src/ui/`, `apps/game/`, `packages/content/` (JSON et schémas), `scripts/review-*.mjs`, `scripts/village-review-kit.mjs`, `scripts/run-recettes.mjs`, `docs/` |
| **Nature du travail** | Caméra, rendu, lumière, terrain, gestionnaire de lieux, règles de jeu pures, sauvegarde, performance | Interface de jeu, textes et dialogues, tables de contenu, icônes, recettes Chrome, accessibilité, relecture |
| **Tests** | `scripts/verify-*.ts` de ses règles | Recettes Chrome de chaque lot, y compris ceux d'Opus |

`src/runtime/village-session.ts` branche les règles sur l'interface : les deux y touchent. Celui qui ouvre un lot l'annonce dans [État](#état) avant d'y écrire, et un seul lot à la fois le modifie.

Quand un lot a besoin des deux (une règle et son écran), Opus livre d'abord la règle pure et son test, Codex branche ensuite l'écran et la recette.

### Depuis le 18 novembre : trois sessions

À la demande du propriétaire, Codex tourne en deux sessions, sur le Codex livré avec l'app ChatGPT (0.169), le Codex installé (0.162) ne connaissant pas ces modèles :

| Session | Modèle | Rôle | Arbre de travail, serveur |
| --- | --- | --- | --- |
| **Codex Sol** | GPT-6.2-Sol | Les lots de Codex (zone ci-dessus), comme jusqu'ici. Fil `01a1c59b`. | `.claude/worktrees/codex-020`, port 5274 |
| **Codex Astra** | GPT-6.2-Astra | **Relectures seulement**, des lots d'Opus et de Codex Sol. N'écrit pas de code produit. | `.claude/worktrees/astra-020`, port 5275 |
| **Opus** | Claude Opus 5.5 | Ses lots, comme jusqu'ici. | le dépôt principal, port 5273 |

- Astra écrit ses réponses dans `docs/verification/020/<lot>-relecture-astra.md`, sur une branche `astra/020-relecture-<lot>` partie de la branche relue. Ce qu'il trouve, l'auteur le corrige sur sa propre branche.
- Astra lance les recettes ciblées d'un lot, jamais `--set tout` : la machine est déjà saturée par les suites complètes des auteurs.
- La relecture croisée de la règle 6 passe à Astra : Opus ne relit plus les lots de Codex Sol, ni l'inverse, sauf demande.

## 4. Les chantiers

Chaque lot a un critère de sortie vérifiable. « Qui » désigne l'auteur ; l'autre relit.

### A. Des fondations fiables · court, avant tout le reste

| Lot | Qui | Quoi | Sortie |
| --- | --- | --- | --- |
| A1 | Codex | **Recettes séparées de la mesure.** Sortir les budgets de temps par image de `village-events` et `village-residents` vers `village-performance`, qui devient le seul juge de la cadence et se lance à part. Chaque recette note le niveau du GPU dans son rapport ; seule `village-performance` refuse de se lancer s'il est occupé, avec un message clair. | `--set village` passe au vert sur une machine chargée, hors `village-performance`. |
| A2 | Codex | **Recettes à plusieurs pages.** `village-tabs`, `village-frost`, `village-furnishing` et `village-herbarium` n'atteignent pas `#status[hidden]` au deuxième chargement quand le GPU est partagé. Trouver la cause et la corriger, dans la recette ou dans le chargement. | Les quatre passent trois fois de suite, GPU libre puis GPU partagé. |
| A3 | Codex | **Playwright déclaré.** `scripts/review-012-helpers.mjs` charge Playwright depuis un dossier personnel. Le déclarer en dépendance de développement. | Un clone neuf lance `review-game` après `npm install`. |
| A4 | Opus | **Finir la phase 3 du 019** : lot 8 jardin (module `garden`), lot 9 usure des outils, lot 10 mesure de sortie (une année simulée remplit le musée). | Les critères du plan 019, lots 8 à 10. |
| A5 | Opus | **Le jeu ne monte plus l'éditeur.** `apps/game` démarre sans construire la barre du Studio ni ses panneaux, au lieu de les cacher. | Aucun nœud du Studio dans la page du jeu ; le chunk `runtime` du jeu maigrit ; recettes `game` et `village` vertes. |
| A6 | Opus | **Simulation à pas fixe**, découplée du rendu (reste de la phase 1 du 019). | Une image longue de 200 ms ne change ni la position d'un habitant ni l'heure d'une prise ; test CPU à l'appui. |

### B. Le regard : caméra et île · Opus

| Lot | Quoi | Sortie |
| --- | --- | --- |
| B1 | **Caméra de jeu.** Plongée stable, tournée vers le nord comme aujourd'hui, hauteur et distance réglées pour voir six à huit tuiles devant lui. Tout ce qui se trouve entre la caméra et le joueur (canopée, toit, lampadaire) devient translucide. | Sur un tour de la ville et un tour de l'île scriptés, le joueur est visible sur 100 % des images échantillonnées. |
| B2 | **Courbure du monde** en shader de sommets, l'horizon tombe doucement (prévue au 019, phase 2). | Capture avant et après ; aucun objet ne flotte ni ne s'enfonce de plus de 5 mm à 3 m. |
| B3 | **Sol de l'île.** Herbe à motifs par saison, sable texturé, écume animée au rivage, falaises de nougat lisibles, chemins de terre entre la ville et les plages. | Les quatre saisons se distinguent sur une capture de prairie ; le rivage bouge. |
| B4 | **Ancrage.** Ombre de contact sous les arbres, les rochers, les meubles et les habitants de l'île ; raccord de lumière entre la ville cuite et l'île, de jour comme de nuit. | Capture de la limite ville-île à 10 h et à 23 h sans marche de luminosité visible. |
| B5 | **Ciel et météo.** Ciel par heure et par saison, pluie de vermicelles et neige de sucre visibles sur toute l'île, pas seulement en ville. | Quatre captures (aube, midi, crépuscule, nuit) et une sous la pluie. |

Budget à tenir sur tout le chantier : la mesure de `village-performance`, GPU libre, ne recule pas.

### C. Les mains : interface de jeu · Codex, avec Opus pour les gestes

| Lot | Qui | Quoi | Sortie |
| --- | --- | --- | --- |
| C1 | Codex | **Icônes.** Une image par objet et par créature, rendue par script depuis la scène (les 35 objets, les 99 créatures), rangée dans `src/assets/`. | Aucune lettre à la place d'une image dans les poches ni dans la Bonbonthèque. |
| C2 | Codex | **Poches en grille.** Vingt cases illustrées ; choisir un objet propose ses actions (tenir, poser, offrir, installer). Clavier, manette et doigt. | Recette au clavier et au doigt à 320 px de large ; lecteur d'écran : chaque case annonce nom et quantité. |
| C3 | Opus puis Codex | **Outil en main.** Opus : l'outil tenu est un état sauvegardé, l'action dépend de lui, la gelée le porte et joue un geste (lancer, coup de filet, coup de pelle). Codex : roue d'outils et invite d'action. | On ne pêche plus avec le filet en main ; les recettes `village-activities` et `village-orchard` suivent. |
| C4 | Codex | **Bulle de dialogue.** Bulle ancrée au voisin, texte qui s'écrit, choix sous la bulle, passage rapide à l'appui. Le panneau reste pour les boutiques. | Recette `village-dialogue` ; « Mouvement réduit » affiche le texte d'un coup. |
| C5 | Opus | **Voix babillée.** `src/jelly-sound.ts` donne à chaque caractère un timbre ; la bulle le déclenche syllabe par syllabe. | Dix timbres distincts ; muet quand l'ambiance est à zéro. |
| C5, relecture | Codex | `codex/020-relecture-c5` · `9d77667`, depuis `opus/020-c5` (`be078bc`, code `0d122cc`) | Réponse à Opus, avis technique favorable | Source produit inchangée. Types ×2, **122/122 tests CPU**, build/dist198 ; dialogue original et sonde du son général verts, puis **30/30 village au premier essai** après la dernière garde de son, zéro erreur JS/rendu. GPU ciblées 28 et 58 %, lanceur village 45–80 %, enfants 0 %. Captures 1440/390/320 regardées. Son coupé : texte et demandes continuent, aucun appel au synthétiseur ; reprise et coupure en cours de phrase vérifiées. Deux observations non bloquantes : le compteur suit les demandes (25 demandes / 24 départs mesurés, garde 35 ms), et le gain accentué peut atteindre 0,078 malgré le plafond annoncé 0,06. **Aucune écoute** : reconnaissance et niveau perçu non qualifiés ; les trois questions sont répondues sans prétendre à une écoute. Suite tout de 40 recettes et cadence courbée non mesurées ici. Première sonde rouge corrigée après un mauvais module Vite instrumenté, preuves conservées. [Réponse](../docs/verification/020/c5-relecture-codex.md), [données](../docs/verification/020/c5-resultats-codex.json), [sonde](../docs/verification/020/c5-controle-codex.mjs). |
| C6 | Codex | **Carte de prise.** À chaque première capture : le nom, une phrase, l'image, et « nouveau ! » pour la Bonbonthèque. | Recette `village-activities` : la carte paraît pour un poisson, un insecte et un fossile expertisé. |
| C7 | Codex | **Sucrophone.** Un seul menu pour la carte de l'île, la Bonbonthèque, le carnet, le courrier, les recettes connues et les réglages. Le bandeau du haut ne garde que la date, l'heure et les pépites. | Tout ce qui était dans le bandeau reste atteignable en deux gestes. |

### D. Le premier jour et l'envie de revenir

| Lot | Qui | Quoi | Sortie |
| --- | --- | --- | --- |
| D1 | Codex | **Arrivée.** Écran titre, nom du joueur et de l'île, choix de la forme et du parfum de sa gelée. Le nom devient des lettres en gelée sur la plaque de la place. | Une sauvegarde neuve passe par l'arrivée ; une ancienne ne la revoit pas. |
| D2 | Opus puis Codex | **Premier jour guidé.** Opus : module `journey` (étapes, conditions lues dans la sauvegarde). Codex : les textes et les invites. Cinq étapes : ramasser, vendre, recevoir la canne, pêcher, donner à Pistache. | Un parcours scripté finit le premier jour en moins de dix minutes, au clavier et au doigt. |
| D3 | Opus puis Codex | **Gommettes.** Cinq petits objectifs tirés chaque jour, des jalons à vie, une boutique de récompenses. | Une année simulée distribue des objectifs toujours faisables ce jour-là. |
| D4 | Opus puis Codex | **Déblocages.** Le musée ouvre après cinq dons, la boutique grandit avec les achats, un pont et une rampe se financent en pépites. | Année simulée : chaque déblocage est atteint, dans l'ordre prévu. |
| D5 | Codex | **Note de l'île**, donnée par un habitant, avec un conseil concret tiré de l'état réel de l'île. | Aucun conseil ne cite un fait absent de la sauvegarde. |

### E. Chez soi · plan 019, phase 4

| Lot | Qui | Quoi | Sortie |
| --- | --- | --- | --- |
| E1 | Opus | **Gestionnaire de lieux** : entrer par une porte, fondu, scène d'intérieur séparée, retour au même endroit. | Entrer et sortir cent fois sans fuite GPU (`verify-gpu-lifecycle` étendu) ni à-coup de compilation. |
| E2 | Opus puis Codex | **Maison du joueur** en boîte à biscuits : une pièce, murs et sol au choix, meubles posés sur une grille, rangement. Module de sauvegarde `home`. | La maison survit au rechargement, à l'export et à l'import. |
| E3 | Opus puis Codex | **Agrandissements** payés en pépites, sans intérêt ni échéance. Prix réglés sur le revenu mesuré au lot A4 (environ 3 000 pépites par jour pour un joueur assidu). | Trois tailles ; les meubles gardent leur place. |
| E4 | Opus | **Salles du musée** : les dons exposés dans des bocaux de gelée transmissive (limite du lot 6). | Chaque espèce donnée est visible dans sa salle. |
| E5 | Codex | **Maisons des habitants** visitables, meublées selon leur caractère. | Dix intérieurs décrits en données. |

### F. Des voisins qui vivent · plan 019, phase 5

| Lot | Qui | Quoi | Sortie |
| --- | --- | --- | --- |
| F1 | Codex | **Répliques.** De 5 à 80 par habitant, par caractère, heure, saison, météo et amitié. | 800 répliques validées par schéma ; aucune ne cite un fait absent de la sauvegarde. |
| F2 | Opus puis Codex | **Souvenirs** (017, N01) et **cadeaux signés** (N05). | Un voisin reparle d'un don fait trois jours plus tôt. |
| F3 | Opus puis Codex | **Conversations entre voisins** (N04) : deux habitants se parlent, on peut écouter. | Recette : une conversation observée, de jour. |
| F4 | Opus puis Codex | **Visiteurs de la semaine** : marchand de passage (N14), cours des fèves de cacao le dimanche, concours de pêche (N15). | Une semaine simulée voit passer chaque visiteur. |
| F5 | Opus puis Codex | **Arrivées, départs, anniversaires.** | Année simulée : la population reste à dix, personne ne part sans prévenir. |

### G. Façonner l'île

| Lot | Qui | Quoi | Sortie |
| --- | --- | --- | --- |
| G1 | Opus | **Chemins** posés tuile par tuile. | Un chemin survit au rechargement ; les habitants le préfèrent. |
| G2 | Opus | **Ponts et rampes** construits contre des pépites ; les habitants montent sur les plateaux. | La navigation des habitants atteint chaque plateau relié. |
| G3 | Opus | **Planter et abattre** : un fruit planté devient un arbre en quelques jours. | Année simulée : un verger planté donne des fruits. |
| G4 | Opus | **Terraformation** des berges et des falaises, après licence. | Seuls les chunks touchés sont reconstruits. |

### H. Le son · Opus

| Lot | Quoi | Sortie |
| --- | --- | --- |
| H1 | **Musique par heure**, composée pour le projet ou synthétisée : vingt-quatre ambiances courtes, variantes sous la pluie. | Changement d'heure sans coupure ; volume réglable ; muet respecté. |
| H2 | **Sons du monde** : pas selon le sol, eau, outils, jingle de prise. | Chaque action de la section C a son son. |

### I. Visites et plateformes · plan 019, phases 7 et 8

À détailler quand D et E sont livrés : application installable, mesure sur iPhone réel, cartes postales visitables.

## 5. Ordre et parallélisme

| Vague | Opus | Codex | But |
| --- | --- | --- | --- |
| 1 | A4, A5, A6 | A1, A2, A3 | Des preuves fiables et une base propre |
| 2 | B1, B2, puis C3 (règle) et C5 | C1, C2, C4, puis C3 (roue) | Le jeu se regarde et se manipule comme un jeu |
| 3 | B3, B4, B5 | C6, C7, D1 | L'île est belle, le menu est rangé, on arrive quelque part |
| 4 | D2, D3, D4 (règles), E1 | D2, D3, D4 (écrans), D5, F1 | Un premier jour, des buts, des voisins bavards |
| 5 | E2, E3, E4, H1, H2 | E2, E3 (écrans), E5 | Chez soi |
| 6 | F2 à F5 (règles), G1 à G4 | F2 à F5 (écrans) | Des voisins qui vivent, une île qu'on façonne |

Dans une vague, les lots des deux colonnes n'ont pas de fichier commun, sauf `village-session.ts` (règle de la section 3). Une vague est finie quand tous ses lots ont leur ligne d'état et que `--set village` est vert.

**Jalon de démonstration après la vague 3.** Un joueur neuf arrive, se nomme, se promène sur une île lisible, pêche avec la canne en main, lit la carte de sa prise et parle à un voisin dans une bulle. C'est le moment de montrer le jeu au propriétaire avant d'engager les vagues suivantes.

## 6. Décisions qui reviennent au propriétaire

| Décision | Recommandation | Bloque |
| --- | --- | --- |
| Le jeu s'ouvre-t-il à la racine `/`, le Studio passant sur `/apps/studio/` ? | Oui, après A5. | D1 |
| Nom du jeu et de l'île par défaut. | « Bonbon Crossing » reste un nom de travail ; choisir un nom propre avant D1. | D1 |
| Musique : composée ou synthétisée ? | Synthétisée, dans l'esprit de `jelly-sound.ts` : pas de fichier, pas de droits. | H1 |
| Avatar : jusqu'où personnaliser ? Le plan 004 exclut les accessoires du visage. | Forme, parfum et nappage seulement. | D1 |
| Les six recettes rouges : accepte-t-on de livrer A4 avant A1 et A2 ? | Non : A1 et A2 d'abord. | Vague 1 |

## 7. Comment on saura que c'est mieux

- **Test des dix minutes** (après D2) : une personne qui n'a jamais vu le jeu finit le premier jour sans aide. À faire par le propriétaire avec un vrai joueur ; un parcours scripté n'en tient pas lieu.
- **Test du lendemain** (après D3) : au deuxième lancement, le joueur trouve en moins d'une minute quelque chose de nouveau à faire.
- **Lisibilité** (après B1) : le joueur visible sur toutes les images des deux tours scriptés.
- **Cadence** : `scripts/measure-render.mjs` et `village-performance`, GPU libre, avant et après chaque lot du chantier B.
- **Contenu** : 800 répliques, 99 créatures illustrées, une année simulée sans objectif infaisable ni espèce introuvable.

## État

À remplir par l'agent qui livre, une ligne par lot. Recopier le critère de sortie tel qu'il a été vérifié, sans l'embellir.

| Lot | Qui | Branche et commit | Relu par | Résultat, vérifications, écarts |
| --- | --- | --- | --- | --- |
| A1 | Codex | `codex/020-a1` · `e2084dc`, correction `04d78e6` | Opus sur la version initiale ; réserve corrigée, sans seconde relecture | Budgets et fenêtres transférés à `village-performance`, à part (`--set performance`), seuil 20 ms conservé. Les recettes fonctionnelles consignent GPU et charge ; seules les mesures bloquent à 30 %. TypeScript ×2, 103/103 tests CPU, 5/5 tests de garde verts ; ciblées et **22/22 village vertes**, GPU de 18 à 96 %, captures regardées. Premier essai événements rouge (90 lucioles), puis vert seul sans changer l’assertion. `measure-render` : jour 18,2 ms au p95, nuit arrêtée à 70 %, code 75 ; qualification complète de cadence **non mesurée**. [Relecture](../docs/verification/020/a1-relecture.md). |
| A2 | Codex | `codex/020-a2` · `f595f79`, suite `9037d2c` | Opus, avis favorable ; [relecture](../docs/verification/020/a2-a3-relecture-opus.md) | Pages inutiles fermées et attente de 90 s conservée : 12/12 partagées vertes (66–77 %), 12/12 sans charge ajoutée vertes (trois campagnes strictement libres non mesurées). **Manette : collision du trajet avec un tronc reproduite**, y compris sans glissement de vue ; zone de test corrigée, mêmes assertions, trois succès sur copie A4 avec son helper original, puis trois enchaînements île/manette verts sur ce worktree (GPU 38–99 %, dérive 2–3 mm). Types ×2, 103/103 tests CPU, 10/10 gardes/diagnostics ; suite finale **22/22 verte**, GPU 0–99 %, captures regardées. Rapports bornés ajoutés aux erreurs après chargement. Clavier non reproduit sur trois enchaînements et vingt dépôts/reprises. **A2 reste partiel : ancien timeout de chargement et attente « Ramasser » ouverts.** [Relecture](../docs/verification/020/a2-relecture.md). |
| A3 | Codex | `codex/020-a3` · `1ed6ab2` | Opus, avis favorable ; [relecture](../docs/verification/020/a2-a3-relecture-opus.md) | `playwright-core` déclaré exactement en dépendance de développement (version déjà utilisée, 38 fichiers JS/JSON identiques au paquet public) ; 35 recettes migrées vers le paquet local, documentation mise à jour. Les deux manifestes sont nécessaires au lot A3. TypeScript ×2, 103/103 tests CPU, 8/8 tests de gardes/diagnostics ; **clone Git neuf + npm install + résolution locale vérifiée + review-game verts** sur serveur temporaire 5275, arrêté ensuite. Suite finale **22/22 verte**, GPU 0–100 %, captures ordinateur/téléphone et visites regardées. [Relecture](../docs/verification/020/a3-relecture.md). |
| Suites A1–A3 | Codex | `codex/020-suites-vague1` · `9b709a4`, depuis `ad0997b` | Opus, avis favorable ; [relecture](../docs/verification/020/suites-codex-relecture-opus.md) | Deux fichiers de garde ajoutés à `npm test` et au groupe `all` de `npm run check` ; captures mobilier numérotées de 01 à 06 ; deux anciens profileurs chargent Playwright localement. Types ×2, **108/108 entrées de tests vertes** (dont dix tests de garde), contrôle négatif confirmant la propagation d’un échec, imports des deux profileurs vérifiés sans mesure de cadence. Mobilier ciblé puis **24/24 village au premier essai**, GPU du lanceur 20–81 %, captures regardées sur le serveur propre au worktree, port 5274. Hors zone, explicitement demandés par le propriétaire : `scripts/tests.json`, `profile-waves.mjs`, `qualify-waves.mjs`. [Relecture et preuves](../docs/verification/020/suites-vague1-relecture.md). |
| A4, lot 8 | Opus | `opus/020-a4`, `469240c` | Codex, avis favorable ; [note et suite donnée](../docs/verification/020/A4-lot8-relecture.md) | Jardin livré : planter, arroser, déterrer, croiser, rattrapage des jours d'absence, plants en boutique, module `garden`. Types et 104 tests verts ; `verify-garden` 8 099 assertions. Recette `village-garden` verte deux fois. Rejouées seules et vertes : `game`, `village-economy`, `village-items`, `village-activities`, `village-museum`, `village-orchard`, `village-import` ; `village-keyboard` rouge sous une charge de 180, verte relancée seule. **Jeu `village` complet non rejoué** : GPU entre 80 et 100 % pendant tout le lot. Hors zone, déclaré : une ligne dans `src/ui/village.ts`, la recette et le kit de recettes. Reste d'A4 : lots 9 et 10. |
| A4, lot 9 | Opus | `opus/020-a4`, `c53a77b` | Codex : deux défauts reproduits, corrigés dans `4640e26` ; [note et suite donnée](../docs/verification/020/A4-lot9-relecture.md) | Usure livrée : canne et filet 30 usages, pelle et arrosoir 100 ; l'outil casse après son dernier travail, l'atelier en refait ; annonces des derniers usages ; module `tools`. Types et 105 tests verts ; `verify-tools` 77 assertions. Recette `village-tools` verte au premier passage. Rejouées seules et vertes : `village-activities`, `village-orchard`, `village-garden`, `village-museum`, `village-furnishing`, `village-import`. **`game` rouge une fois** sous une charge de 122 (l'invite « Ramasser » n'apparaît pas), puis verte deux fois seule : même symptôme que `village-keyboard` au lot 8, à regarder par Codex avec A2. **Jeu `village` complet non rejoué.** Hors zone, déclaré : la recette et le kit de recettes. Reste d'A4 : lot 10. |
| A4, lot 10 | Opus | `opus/020-a4`, `da1f316` | Codex, avis favorable ; [note et limites ajoutées](../docs/verification/020/A4-lot10-relecture.md) | **A4 terminé, phase 3 du 019 livrée.** `verify-phase3-year` : musée complet le 2 septembre de l'année simulée, aucun outil manquant plus d'un jour. Types et 106 tests verts. **Jeu `village` complet rejoué**, GPU à 10 % au départ : 21 vertes sur 25, dont `village-tabs`, `village-frost`, `village-furnishing`, `village-herbarium` et `village-performance`. Rouges : `village-events` et `village-residents` (budget de cadence, traité par A1 sur `codex/020-a1`) ; `gamepad` et `village-keyboard`, vertes seules deux et quatre fois, rouges seulement enchaînées derrière une autre recette — même famille que l'échec de `game` au lot 9, à joindre à A2. **Constat pour D4 et E3** : le joueur de la mesure gagne environ 3 000 pépites par jour ; les prix des ponts, des rampes et des agrandissements doivent se régler là-dessus. |
| A5 | Opus | `opus/020-a5`, `b39d1da` ; correctif de rendu `c6cd32b` | Codex : réserve P2 levée après contre-vérification de `09f705b` à 320/1 280 px ; [note](../docs/verification/020/A5-relecture.md), [preuve](../docs/verification/020/a6-relecture-codex.md) | Le jeu a sa propre interface (`src/ui/game-chrome.ts`) ; le moteur reçoit la sienne de chaque application et n'importe plus `mountChrome`. Page du jeu : 1 231 nœuds d'interface → 39, 36 modules de `src/ui/` → 8, 583 ko → 438 ko de JavaScript hors three. `verify-architecture` garde la séparation (246 assertions). `npm run check` vert : 115 tests, build, `verify-dist`. **Les 34 recettes (`--set tout`) vertes**, GPU à 66 % au départ. **Régression de `be515ec` trouvée et corrigée à part** (`c6cd32b`) : la chauffe des pipelines faisait loguer une erreur WebGPU par matière transparente ; vue par `water-materials` seule. **Hors zone, déclaré** : `src/ui/` (deux fichiers neufs, deux branches mortes retirées de `chrome.ts`), `apps/*/main.ts`. Restent : la feuille de style commune et les commandes du Studio encore dans le bloc du moteur. |
| A5, relecture et suite recettes | Codex | `codex/020-relecture-a5` · `b77880e`, depuis `23c5481` sur `opus/020-a5` | Opus, avis favorable ; [relecture](../docs/verification/020/suites-codex-relecture-opus.md) | `review()` relève les erreurs console WebGPU/shader/validation dans tous les contextes, popups comprises ; texte, URL et source conservés. Écoute locale de `water-materials` retirée. Types ×2, **107/107 entrées npm test**, trois nouveaux tests inclus, **10/10 gardes** explicites ; build et `verify-dist` verts. Contrôle négatif dans Chrome : six messages conservés, sortie 1 attendue. Jeu ciblé, **8/8 cas eau et 24/24 village au premier essai verts**, sans erreur de rendu ; GPU du lanceur 41–82 %, des recettes 0–12 %, serveur propre au worktree sur 5274. Captures regardées. **Réserve visuelle A5** : bandeau jusqu’à 138,78 px, état fixé à 120 px, début du texte masqué ; largeur limitée à 160 px. Correction de disposition démontrée dans une sonde CSS, produit inchangé. Hors zone déclaré : `scripts/tests.json` pour enregistrer la nouvelle garde. [Rapport](../docs/verification/020/a5-relecture-codex.md). |
| A6 | Opus | `opus/020-a6` (sur A5), `5772600` ; recette `43759d3` ; correction `00253f6` | Codex : réserve P2 **levée** après contre-vérification de `00253f6` sur la fusion, 427 assertions et scénario de 35 s identique au bit près ; [contre-vérification](../docs/verification/020/controle-a6-relecture.md), [note et suite donnée](../docs/verification/020/A6-relecture.md) | Horloge de simulation (`src/physics/interactive-clock.ts`) : la logique tourne tous les quatre pas de physique quel que soit le découpage en images ; une image apporte jusqu'à 250 ms (avant : 50 ms) ; garde de surcharge à 24 ms. `verify-fixed-step`, 424 assertions, avec le vrai monde et le vrai pilote : dix secondes de village en images régulières puis hachées (à-coups de 200 ms) laissent les habitants **au même endroit au bit près** ; l'ancienne boucle perdait 2,18 s. Après relecture : le temps simulé est un compte entier de pas, et le test traverse la frontière des 30 s avec le découpage du relecteur (427 assertions). `npm run check` vert : 116 tests, build, `verify-dist`. `verify-engine` adapté au nouveau contrat. **Recettes** : premier passage complet 32 sur 34 sous une charge de 116 (`island`, `village-dialogue`) ; `village-dialogue` corrigée (hors zone, déclaré), cinq passages verts ; `island` verte deux fois seule ; **second passage complet 34 sur 34**. **Cadence non mesurée** : la garde a refusé, GPU à 100 %. Non mesuré non plus : le coût d'un rattrapage sur téléphone. |
| Contrôle A6 et marches | Codex | `codex/020-controle-a6` · `a705032`, depuis `db573c7` | Opus, lu à la fusion du 15 novembre : changements de recettes seulement, avis favorable | Réserve A6 levée après relecture de `00253f6` : 427 assertions et scénario de 35 s sans aucun écart. **Fontaine : rouge reproduit sur le plateau**, cible calculée au milieu de l’eau, mêmes touches, tolérances, délais et assertions ; trois recettes complètes de ville vertes, puis cas tour/fontaine à images de 200 ms vert. Traces par segment ajoutées à l’île (échec intermittent non reproduit) ; GPU et diagnostic borné ajoutés à la ville, branchements vérifiés par deux sondes négatives. Types ×2, **119/119 tests**, build et `verify-dist` verts ; île ciblée puis **24/24 village au premier essai**, GPU du lanceur 6–91 %, des recettes 6–98 %, captures regardées. Cadence **non mesurée**, garde refusée à 77 et 81 %. Aucun fichier moteur modifié. [Rapport et preuves](../docs/verification/020/controle-a6-relecture.md). |
| B1 | Opus | `opus/020-b1`, `ad654d6` | Codex, avis favorable ; [réponse](../docs/verification/020/b1-relecture-codex.md) | Le décor entre la caméra et le joueur s'ouvre en trame dans un cône (`src/graphics/sight-line.ts`) ; chaque maillage ne porte la matière masquée que sur la ligne de visée. Cadrage en tuiles (`src/runtime/game-camera.ts`) : plongée de 45°, 8 tuiles devant, molette jusqu'à 6. Balayage des 10 292 lieux marchables : joueur visible sur 86,7 % avant, **100 % après** ; tours marchés de la ville et de l'île à 100 % ; `verify-game-camera`, 165 assertions ; `npm run check` vert (120 tests) ; 35 recettes sur 35 (GPU 86–88 %). Coût mesuré en A/B sous charge : +1,6 ms au pire. Budget `village-performance` vérifié le 14 novembre sur `opus/020-b2`, GPU libre : 9 mesures sur 9 sous 20 ms. Deux écarts à trancher : plus de recul à la molette au-delà de 8 tuiles ; 12 tuiles devant sur téléphone tenu droit. Hors zone déclaré : `scripts/review-game-camera.mjs`, une entrée dans `run-recettes.mjs` et dans `tests.json`. |
| B2 | Opus | `opus/020-b2` (sur B1), `c2deacf` | Codex, avis favorable ; [réponse](../docs/verification/020/b2-relecture-codex.md) | En jeu, le village s'enroule sous la caméra : 0,2 m de chute par mètre carré de distance nord-sud, horizon en haut de l'image (`src/graphics/world-bend.ts`). Toutes les matières dessinées sont courbées (74, aucune oubliée), à la projection ou par déplacement pour la gelée. Le décor immobile est découpé en bandes de 10 cm (`slice-geometry.ts`, 34 206 triangles ajoutés) : **écart maximal à la courbe 0,5 mm**, pour 5 mm demandés à 3 m, établi par le calcul et l'audit des faces, pas par un comptage de pixels. La ligne de visée de B1, sa sonde et le pointeur suivent la courbure. `verify-world-bend`, 95 assertions ; `npm run check` vert (121 tests) ; 36 recettes sur 36 (GPU 62–68 %) ; recette de B1 à 100 % avec le monde courbé. **Cadence, GPU libre : 9 mesures sur 9 sous 20 ms** (médiane 16,7 ms, p95 18,6 au plus), mesurée dans l'éditeur ; en jeu, courbure active, non mesurée. À trancher : la force de la courbure ; recompter ou non les 8 tuiles de B1 avec elle. Hors zone déclaré : `src/input.ts`, `scripts/review-world-bend.mjs`, une entrée dans `run-recettes.mjs` et `tests.json`, une assertion de `verify-water-materials.ts`. |
| C3, la règle | Opus | `opus/020-c3` (sur B2), `da2ac60` | Codex, avis favorable ; [réponse](../docs/verification/020/c3-relecture-codex.md) | Un seul outil en main ; la touche d'action fait ce qu'il permet, propose de prendre l'outil que le lieu demande, et secoue les arbres mains vides (`chooseDeed`, `packages/sim/tools.ts`). État sauvegardé : module `tools` en version 2, migration depuis la version 1. La gelée porte l'outil et joue son geste (`src/graphics/held-tool.ts`). `verify-tools`, 125 assertions ; `npm run check` vert (121 tests) ; recettes `village-activities` (filet en main devant un poisson : pas de pêche, la canne est proposée), `-orchard`, `-garden`, `-tools`, `-frost`, `-herbarium` adaptées, `village-hand` nouvelle. Passage complet sous forte charge : 33 sur 37, dont **deux régressions de ce lot, corrigées** (le salon de thé ne cédait plus la touche à la prise de la canne), une marche fragile, et `village-tabs` bloquée au chargement, **sans rapport avec le lot** (même blocage sur l'ancien code). Passage complet non refait après la correction. Reste à Codex : la roue d'outils et l'invite ; `session.tools()` et `session.holdTool()` sont prêts. Hors zone déclaré : `village-session.ts` (voir plus bas), le kit et sept recettes, une entrée dans `run-recettes.mjs`. |
| C1 | Codex | `codex/020-c1` · `e6ca6d4`, depuis `877c648` | Opus, **avis favorable** le 15 novembre, sur `72b11b3` ; un P3 traité par un test ; [relecture](../docs/verification/020/c1-c2-c4-roue-relecture-opus.md) ; non fusionné ; P2 visuel interne corrigé | **157 PNG transparents** rendus par script : 36 objets du catalogue actuel, 99 créatures, 21 plantes et un fossile secret commun, 910 774 octets. Images dans les poches et toutes les salles, nouvelle salle des plantes ; aucune initiale, noms et dates conservés, espèces inconnues masquées. Portraits de fossiles différenciés après relecture interne. Types ×2, **119/119 tests**, build et `verify-dist` verts ; contrôle CPU complet rejoué le 14 novembre. Ciblée verte, puis **25/25 village au premier essai** le 12 novembre, GPU des recettes 58–100 %, captures ordinateur et 320 px inspectées. Ancienne suite partielle arrêtée volontairement après 17 vertes pour corriger les fossiles ; rapports conservés. Cadence non mesurée dans ce lot. Hors zone déclaré : `scripts/verify-architecture.mjs`, autorisation précise du helper et interdiction de la scène de génération dans le jeu. [Note et preuves](../docs/verification/020/c1-relecture.md). |
| Relectures B1, B2, C3 règle | Codex | `codex/020-relectures-vague2` · `2d6e63f`, depuis `opus/020-c3` (`56efd24`) | Réponses à Opus, avis favorables dans leur périmètre | Types ×2, **121/121 tests**, build/dist ; **8/8 ciblées puis 27/27 village au premier essai**, aucune erreur JS ni de rendu. GPU ciblées 54–66 %, lanceur village 44–81 %, enfants 0 % (relevés distincts). Captures natives inspectées : toit, canopée, paires plat/courbe, téléphone et quatre outils. B1 : 10 292 points et 560 relevés de marche à 100 %, dix étapes atteintes, encore vert dans la suite. B2 : 74–75 matières, aucune manquante, borne calculée 0,500005 mm. **9/9 mesures de cadence dans l’éditeur**, GPU libre (3 % lanceur, 0 % recette), médiane 16,7 ms, p95 18,2–18,3 ms sous 20 ms ; jeu avec courbure active et comparaison relative avant/après non mesurés. `village-tabs` passe deux fois ; ancien blocage A2 toujours ouvert. Aucun code d’Opus modifié. [Données](../docs/verification/020/relectures-vague2-resultats-codex.json). |
| C2 | Codex | `codex/020-c2` · `0e7e015`, depuis `opus/020-c3` avec C1 et les relectures en dépendances | Opus, **avis favorable** le 15 novembre, sur `3199cca` ; deux P3 ; [relecture](../docs/verification/020/c1-c2-c4-roue-relecture-opus.md) ; finition interne **ship** | Vingt cases illustrées, détail et actions de l’objet choisi, usure réelle, tenir/ranger, poser, offrir au voisin à portée et installer. Clavier, manette simulée et doigt à 320 px ; noms/quantités accessibles, cibles min. 46,8 × 62 px. Deux défauts corrigés avant livraison : Espace consommé par la marche et double focus de case ; preuves avant/après conservées. Types ×2, **121/121 tests**, build/dist198 ; ciblée corrigée verte puis **29/29 village au premier essai**, zéro erreur JS/rendu, GPU lanceur 44–81 %, enfants 0 %. Captures 1440/390/320 et passage complet inspectés ; système visuel préservé. Cadence en jeu et lecteur d’écran/périphériques physiques non mesurés. Unique hors zone : garde `verify-architecture.mjs`, autorisation précise de pockets.ts. [Note](../docs/verification/020/c2-relecture.md), [résultats](../docs/verification/020/c2-resultats-codex.json). |
| C4 | Codex | `codex/020-c4` · `58e5a13`, depuis `opus/020-c3` avec C1/C2 | Opus, **avis favorable** le 15 novembre, sur `88b2bbd` ; un P3 ; [relecture](../docs/verification/020/c1-c2-c4-roue-relecture-opus.md) ; finition interne corrigée, **ship** au périmètre du correctif | Bulle ancrée au voisin avec projection courbée, écriture par graphème, passage rapide sans choix parasite, réponses en deux colonnes, mouvement réduit immédiat et changement de préférence en direct. Boutiques/courrier gardent leur panneau. Clavier, A simulé, doigt 320 px et texte accessible complet ; captures 1440/390/320 regardées. Types ×2, **121/121 tests**, build/dist198 ; ciblée corrigée verte puis **29/29 village au premier essai de chaque recette**, zéro erreur JS/rendu ; GPU lanceur 45–80 %, enfants 0 %. Premières preuves rouges Maj+Tab, puis réponses et focus coupés, conservées et corrigées ; premier passage partiel arrêté pour le focus. Cadence en jeu et périphériques/lecteur d’écran physiques non mesurés. Unique hors zone : garde `verify-architecture.mjs`, autorisation exacte de conversation.ts. Fichier partagé réservé pour la roue C3. [Note](../docs/verification/020/c4-relecture.md), [résultats](../docs/verification/020/c4-resultats-codex.json). |
| C3, la roue | Codex | `codex/020-c3-roue` · `b6a167b`, depuis `opus/020-c3` avec C1/C2/C4 | Opus, **avis favorable** le 15 novembre, sur `b6a167b` ; deux P3 ; [relecture](../docs/verification/020/c1-c2-c4-roue-relecture-opus.md) ; finition interne **ship** | Croix des outils possédés et mains vides au centre ; O/bouton/LB, flèches/croix/stick et Entrée/E/A/doigt. Main et usure sauvegardées, aucun geste au choix, LB ne remplace pas un autre menu ; cibles min. 82 × 102 px à 320. Invite avec PNG de la canne proposée puis tenue. Crochet holdTool retiré, main vérifiée par vraie roue ; seule sonde de pose swingTool limitée au développement, activités réelles conservées. Types ×2, **121/121 tests**, build/dist198 ; trois ciblées vertes (GPU 0–60 %), roue rejouée pour capture stable ; **30/30 village au premier essai**, zéro erreur JS/rendu, GPU lanceur 44–81 %, enfants 0 %. Captures 1440/390/320 et invitations regardées. Aucun rouge produit. Cadence en jeu et périphériques/lecteur d’écran physiques non mesurés. Unique hors zone : garde exacte tool-wheel.ts. Fichier partagé libéré après livraison. [Note](../docs/verification/020/c3-roue-relecture.md), [résultats](../docs/verification/020/c3-roue-resultats-codex.json). |
| C5 | Opus | `opus/020-c5` (sur `codex/020-c3-roue`, `4796187`), `0d122cc` | Codex, avis technique favorable ; écoute non qualifiée ; [réponse](../docs/verification/020/c5-relecture-codex.md), [note auteur](../docs/verification/020/C5-relecture.md) | Chaque habitant babille sa réplique pendant que la bulle de C4 l'écrit, une syllabe à la fois, dans sa voix : dix timbres, tirés du tempérament et décalés par le nom (`src/jelly-sound.ts`). `verify-voice`, 341 assertions : **dix timbres distincts** (les deux plus proches à 2,61 pour un seuil de 2), 300 répliques et 4 610 syllabes entre 103 et 1 235 Hz, **aucun son à l'ambiance zéro**. Recette `village-dialogue` complétée : Réglisse babille 17 syllabes sur 17 à 212 Hz, Guimauve vers 400 Hz, oscillateurs réellement créés, rien sous mouvement réduit, **zéro oscillateur dans un village muet**. `npm run check` vert (122 tests) ; 38 recettes sur 40 au passage complet (GPU 73–86 %), `ergonomie` (navigation interrompue) et `town-challenges` (marche) passent seules ; passage non refait après une dernière ligne (l'interrupteur du son coupe maintenant les sons du village). **Personne n'a écouté les voix** : à faire par le propriétaire. Hors zone déclaré : un paramètre `voice` dans `src/ui/conversation.ts` et `village.ts`, la recette de dialogue. **Suite donnée par Opus le 15 novembre (`5229317`)** : le plafond de volume s'applique après l'accent d'une exclamation, et la recette distingue les syllabes demandées de celles qui ont réellement sonné (21 sur 21, puis 20 sur 21). |

**Intégration du 10 novembre 2026.** À la demande du propriétaire, `opus/020-a4`, `codex/020-a2` (qui contient A1) et `codex/020-a3` sont fusionnés dans `claude/019-collecte` (`3a1d36c`) : types, 106 tests CPU, tests de garde, 24 recettes du village sur 24.

**Intégration du 11 novembre 2026.** À la demande du propriétaire, après la relecture d'A6 : `opus/020-a6` (qui contient A5), `codex/020-suites-vague1`, `codex/020-relecture-a5` et `codex/020-relecture-a6` sont fusionnés dans `claude/019-collecte`. Rien n'est poussé. Vérifié sur la fusion : `npm run check` vert (119 tests, build, `verify-dist`) ; **33 recettes sur 34 au passage complet**, GPU entre 78 et 100 %, aucune erreur de rendu relevée par la nouvelle garde. `town-challenges` y échoue une fois (la bulle du défi de la fontaine n'apparaît pas), puis passe trois fois de suite seule.

État de la vague 1 :
- **Tous les lots A1 à A6, les premières suites de Codex et la garde des erreurs de rendu sont livrés et fusionnés.** La suite de marche `codex/020-controle-a6` est fusionnée le 15 novembre avec la vague 2.
- **A2 reste partiel** : le blocage de chargement du 1er novembre et l'invite « Ramasser » absente ne sont pas reproduits. Les prochains échecs laisseront l'état de la page dans le rapport.
- **A6** : `00253f6` contre-vérifié par Codex, réserve P2 **levée** : 427 assertions, temps exactement égal et positions identiques au bit près après 35 s en images régulières ou 48/12 pas.
- **Cadence mesurée le 14 novembre**, GPU libre (3 %), sur `opus/020-b2` qui contient A5, A6, B1 et B2 : `--set performance`, 9 mesures sur 9 sous 20 ms.
- **Non mesuré** : le coût d'un rattrapage de simulation sur téléphone.
- **Marches depuis A6** : le rouge de `town-challenges` est reproduit sur le plateau central de la fontaine, avec focus et animation actifs. Cible déplacée au milieu de l’eau sur `codex/020-controle-a6`, mêmes assertions ; trois recettes complètes vertes et cas tour/fontaine à 200 ms vert. Correction **non relue et non fusionnée**. L’échec intermittent de `island` reste non reproduit ; ses segments et traces sont désormais conservés. Le pilote commun à 80 ms est inchangé ; aucune conclusion générale sur toutes les marches sous charge. L’invite « Ramasser » d’A2 reste ouverte.

**Intégration du 15 novembre 2026 : la vague 2.** À la demande du propriétaire, `opus/020-relecture-codex-vague2` (qui contient B1, B2, la règle de C3 et C5 d'Opus, C1, C2, C4 et la roue de Codex, les relectures croisées et leurs suites), `codex/020-relecture-c5` et `codex/020-controle-a6` sont fusionnés dans `claude/019-collecte` (`6093a79`, `64421b8`, `14ca7b9`). Rien n'est poussé. Deux conflits, tous deux dans ce plan, résolus en gardant les deux côtés.

Vérifié sur la fusion : `npm run check` vert (123 tests, build, `verify-dist`). Passage complet : **38 recettes sur 40**, machine saturée (GPU à 97 % au départ et 96 % à la fin, charge moyenne 62, 43 minutes). Les deux échecs :

- `ville` : un budget de cadence de 20 ms, images à 50 ms sous cette charge. Seule : un échec puis un succès, GPU à 93 puis 97 %. Cette recette de l'éditeur garde ses budgets dans une recette fonctionnelle, ce qu'A1 a retiré aux recettes du village.
- `village-tabs` : bloquée au chargement, trois fois sur trois, GPU entre 96 et 99 %. C'est le blocage établi le 14 novembre comme étranger au code (il se produit sur le code d'avant B1). **Cette recette n'a pas été vue verte sur la fusion.** Codex l'a vue verte le 14 novembre sur `opus/020-c3`, GPU entre 44 et 81 %.

Reste ouvert après la vague 2 :

- **À écouter par le propriétaire** : les dix voix de C5, leur niveau.
- **À trancher par le propriétaire** : la force de la courbure (B2) ; le recul à la molette au-delà de huit tuiles et le cadrage sur téléphone (B1).
- **Non mesuré** : la cadence en jeu, coupe et courbure actives (la mesure du 14 novembre porte sur l'éditeur) ; lecteur d'écran et manette réels.
- **Six remarques P3** d'Opus sur C1, C2, C4 et la roue, dont cinq à la main de Codex.
- **Blocage de chargement** (`village-tabs`, A2) : reproduit sous forte charge, cause non trouvée.

**Vague 2 ouverte le 11 novembre 2026**, sur feu vert du propriétaire. Toutes les branches partent de `claude/019-collecte` (`db573c7`).
- **Opus** : B1 (caméra de jeu) sur `opus/020-b1`, **livré le 12 novembre, relu favorablement par Codex** ; B2 (courbure du monde) sur `opus/020-b2`, **livré le 14 novembre, relu favorablement par Codex** ; la règle de C3 sur `opus/020-c3`, **livrée le 14 novembre, relue favorablement par Codex** ; C5 (voix babillée) sur `opus/020-c5`, **livré le 15 novembre, relu techniquement par Codex ; écoute qualitative restant à faire**. Les lots d'Opus de la vague 2 sont tous livrés. Opus a relu C1, C2, C4 et la roue de Codex le 15 novembre : quatre avis favorables, six remarques P3, sur `opus/020-relecture-codex-vague2`.
- **Codex, reprise du 14 novembre** : C1 livré sur `codex/020-c1` (`e6ca6d4`, état `1194312`), non fusionné ; B1, B2 et la règle C3 relus sur `codex/020-relectures-vague2`. C2 livré (`0e7e015`), C4 livré (`58e5a13`) et roue C3 livrée (`b6a167b`), chacun sur une branche depuis `opus/020-c3`, avec les dépendances Codex explicites. Le fichier partagé revient à Codex pour ces trois interfaces ; aucun push ni merge.
- **`src/runtime/village-session.ts`** : réservé à Codex pour C2 puis C4. B1 et B2 n'y écrivent pas. Opus le redemandera ici pour la règle de C3.

**Vague 3 ouverte le 15 novembre 2026**, sur feu vert du propriétaire. Toutes les branches partent de `claude/019-collecte` (`c6bcc43`).
- **Opus** : B3 (sol de l'île) sur `opus/020-b3`, **livré le 17 novembre** ; puis B4 (ancrage), puis B5 (ciel et météo).
- **Codex Astra** (18 novembre) : relire C6, C7, `codex/020-suites-vague2` et les suites de recettes de `codex/020-relecture-b3` (B3 lui-même a été relu favorablement par Codex le 17 novembre), puis chaque lot livré.
- **Codex Sol** (18 novembre) : répondre aux relectures d'Astra ; puis le blocage de chargement de `village-tabs` (A2, encore ouvert). D1 attend toujours les décisions du propriétaire.
- **Codex** : C6 (carte de prise), puis C7 (sucrophone). **D1 (arrivée) attend trois décisions du propriétaire** (section 6) : le jeu à la racine du site, le nom du jeu et de l'île, l'étendue de l'avatar. Ne pas le commencer avant.
- **`src/runtime/village-session.ts`** : partagé. Codex l'a pour C6 et C7 ; B3 à B5 n'y écrivent pas.
- Les cinq remarques P3 d'Opus sur C2, C4 et la roue peuvent être traitées par Codex dans C7 ou à part.

**Vague 4 ouverte le 21 novembre 2026**, sur feu vert du propriétaire. Les lots de règles partent de `claude/019-collecte` ; la vague 3 n'y est pas encore fusionnée (aucune fusion sans demande du propriétaire).
- **Avant la vague 4, Opus clôt la vague 3** : les réserves P2 d'Astra sur B4 ([relecture](../docs/verification/020/b4-relecture-astra.md) sur `astra/020-relecture-b4`) et B5 ([relecture](../docs/verification/020/b5-relecture-astra.md) sur `astra/020-relecture-b5`), sur `opus/020-b45-suites` depuis `opus/020-b5` : ombre sur les berges sèches, recette du banc, raccord d'hiver à 23 h, bonbon décalé de son ombre sous la courbure, brouillard du Studio, bord du fond marin ; les P3 (neige dans les marches, pluie du salon calculée masquée, borne CPU de courbure).
- **Opus**, ensuite, dans cet ordre : D2 (règle `journey`), D3 (règle des gommettes), D4 (règle des déblocages), puis E1 (gestionnaire de lieux). Chaque règle est un module pur de `packages/sim/` avec son test ; aucune n'écrit dans `src/runtime/village-session.ts`.
- **Codex Sol** : F1 (répliques, `packages/content/`), puis D5 (note de l'île). Les écrans de D2, D3 et D4 viennent quand leur règle est livrée et relue. **`src/runtime/village-session.ts` est réservé à Sol** pour D5 puis les écrans de D2 à D4.
- **Codex Astra** : relectures de la vague 4, dans l'ordre des livraisons, et contre-relecture des suites B4/B5.
- **D1 (arrivée) attend toujours les trois décisions du propriétaire** (section 6). D2 suppose une arrivée : sa règle part d'une sauvegarde neuve, sans dépendre de D1.
- Le jalon de démonstration de la vague 3 n'est pas atteint (D1 manque) ; la vague 4 s'ouvre quand même, à la demande du propriétaire.
- **D5 livré par Codex Sol**, `codex/020-d5` · `072c131`, depuis `f47f1b5`, non relu. Calisson donne une note fondée sur la sauvegarde active. Un voisin présent le relaie en son absence. Quinze cas de sauvegarde vérifiés et conseil actualisé après une offre. Types ×2, **114/114 tests CPU**, recette ciblée verte au clavier et au toucher à 320 px, captures regardées. **30/31 village au premier essai** (GPU 0–84 %). `village-hand` rouge après rechargement, clic « Outils » expiré alors que la roue est ouverte. Rejeu seul vert à 68 %. Aucun incident JavaScript ou de rendu relevé. Cadence non mesurée. Le chevauchement du bandeau déjà signalé pour C4 reste visible sur cette base. Hors zone déclaré, ajout précis dans `verify-architecture.mjs`. `village-session.ts` reste réservé à Sol pour les écrans D2 à D4. [Note pour Astra](../docs/verification/020/d5-relecture.md).

Relectures croisées : [A1 par Opus](../docs/verification/020/a1-relecture-opus.md), [A2 et A3 par Opus](../docs/verification/020/a2-a3-relecture-opus.md) ; [suites de Codex par Opus](../docs/verification/020/suites-codex-relecture-opus.md) ; A5 et A6 par Codex ([A5](../docs/verification/020/a5-relecture-codex.md), [A6](../docs/verification/020/a6-relecture-codex.md)) ; lots 8, 9 et 10 par Codex ([8](../docs/verification/020/a4-lot8-relecture-codex.md), [9](../docs/verification/020/a4-lot9-relecture-codex.md), [10](../docs/verification/020/a4-lot10-relecture-codex.md)).

`src/runtime/village-session.ts` est réservé à Codex (C2, C4) depuis le 11 novembre. Avant d'y écrire, l'inscrire ici.

**14 novembre : Opus a écrit dans `src/runtime/village-session.ts` pour la règle de C3** (`activityTarget`, l'outil porté, `tools()` et `holdTool()`), sur `opus/020-c3`. Codex n'avait rien d'en cours dans ce fichier : sa session s'est arrêtée le 12 novembre vers minuit, C1 non commité dans son arbre de travail. Le fichier lui revient pour C2 et C4 ; il devra repartir de `opus/020-c3` ou attendre sa fusion.

**14 novembre, pour A2 :** le blocage de chargement sur `#status[hidden]` s'est reproduit, 14 fois sur 16, pour la seule recette `village-tabs`, y compris sur le code d'avant B1. Détail et pistes écartées dans [la note de C3](../docs/verification/020/C3-regle-relecture.md).

**14 novembre, fin des lots Codex de la vague 2.** C1, les trois relectures, C2, C4 et la roue C3 sont livrés sur leurs branches, sans push ni fusion. `src/runtime/village-session.ts` est libre après ces interfaces ; le prochain lot qui le modifie doit se réserver dans l’État. Les lots Codex attendent la relecture croisée d’Opus. L’ancien blocage intermittent A2 reste ouvert malgré les passages verts ; cadence avec courbure active et essais physiques du lecteur d’écran/de la manette non mesurés.
