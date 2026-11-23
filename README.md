# Jelly Text

Sur la branche bêta, **Jelly World** s’ouvre à `/` et le **Studio Jelly Text** à `/apps/studio/`. Les anciens liens de composition à la racine restent utilisables. `/apps/game/` redirige vers le jeu. Voir [les points d’entrée](apps/README.md) et [le plan de bêta](plans/021-beta-publiable.md).

Playground WebGPU de caractères en gelée. TypeScript 7.1 bêta, Vite 8 et Three.js r186, sans framework UI.

La [mise à jour des dépendances](docs/dependencies.md) détaille les versions, les usages des nouveaux types ES2026/WebGPU et les pistes restantes. TypeScript est fixé à `7.1.0-beta`, la version 7.1 publiée au moment de cette migration.

## État courant (28 octobre 2026)

Deux entrées : le **Studio** à **/** et le **jeu** à **/apps/game/**. Le [plan 019](plans/019-bonbon-crossing-architecture.md) (section « État ») suit l'avancement ; ses premières sections décrivent le point de départ du 24 octobre.

- **Livré et fusionné dans `codex/grok-g10-a11y`** : phases 0 à 2 du plan 019 (jeu et Studio séparés, sauvegarde IndexedDB, dix habitants, île en tuiles autour de la ville) et découpage partiel de `src/runtime.ts`.
- **En cours sur `claude/019-collecte`** : phase 3, lots 1 à 3. Les tables de 99 créatures (34 poissons, 35 insectes, 22 fossiles, 8 coquillages) et le lieu de chaque tuile de l'île sont en données et testés. **La pêche s'en sert** : des ombres de poissons nagent le long des rives, et la prise dépend du lieu, du mois et de l'heure ; les quatre anciennes prises sont devenues des rebuts rares. Insectes, fossiles et coquillages ne sont pas encore branchés. Les corrections des trois défauts de sauvegarde relevés par l'audit du 28 octobre sont sur la même branche (import avec les meubles, onglet en retard, lecture en échec).
- **Vérifié le 29 octobre** : `npm run check` vert (108 tests CPU, types, build, `verify-dist`) ; les 31 recettes Chrome (salon, ville, village) vertes, `seasons` au second passage après un raté de synchronisation sous charge ; `village-performance` entre 18,1 et 18,7 ms au p95 dans les trois modes, jour et nuit, ombres de poissons comprises (17,7 ms le 28 octobre, sur le même Mac partagé).
- **Pas encore fait** : boucle de simulation indépendante à 30 Hz, insectes, fossiles et coquillages de la phase 3, musée, jardin, maison, multijoueur. Tactile et manette ne sont vérifiés qu'en simulation : pas de mesure sur iPhone réel, manette réelle ni lecteur d'écran.

## Lancer et vérifier

Depuis la racine du worktree, utiliser Portly conformément à `AGENTS.md`. Commencer par `portly status` et réutiliser un serveur sain qui sert **ce checkout** : vérifier son chemin et son port dans Portly. Un autre worktree demande son propre serveur et un autre port. Pour un travail durable, créer un projet et un serveur Portly ; pour une recette bornée :

```sh
portly temp 'npm run dev -- --port 5286' --name jelly-recette --path "$PWD" --port 5286 --timeout 30m
```

Prévisualisation du build compilé sur un autre port ; arrêter cette session après la recette :

```sh
build_id="$(portly temp 'npm run build' --path "$PWD" --timeout 30m)"
portly wait "$build_id"
preview_id="$(portly temp 'npm run preview -- --host 127.0.0.1 --port 5285 --strictPort' --name jelly-preview --path "$PWD" --port 5285 --timeout 30m)"
# Ouvrir http://127.0.0.1:5285/, puis :
portly stop "$preview_id"
```

Le dossier `dist/` se sert tel quel (chemins relatifs). Le lot 5 a refermé la porte de sortie ; aucune publication automatique.

Vérification complète bornée :

```sh
job_id="$(portly temp 'npm run check' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

`check` exécute les tests de SDF, topologie, briques, physique, saisie, contrats, services, laboratoire, capture, états UI, intégration physique et cycle de vie des ressources Three.js, puis TypeScript et le build de production. Les tests CPU ne remplacent pas la qualification GPU accessible dans **Réglages → Mesures → Vérifier le calcul GPU**.

Les tests CPU sont listés par groupe dans `scripts/tests.json` et lancés en parallèle par `scripts/run-tests.mjs` (un processus Node par test) : `npm test` pour le groupe principal, `node scripts/run-tests.mjs all --filter village` pour un sous-ensemble, `--serial` pour retrouver l'ordre d'avant. Un nouveau test s'ajoute dans `tests.json`.

La vérification des pixels des atlas demande `python3` avec Pillow ; la cuisson demande Blender. Les 32 parcours fonctionnels tournent dans Chrome installé visible (ensembles `salon` : 6, `ville` : 4, `village` : 22, ou `tout`). Pour le village :

```sh
job_id="$(portly temp 'node scripts/run-recettes.mjs http://127.0.0.1:5273/ --set village --retry-failed' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

`npm install` installe `playwright-core`, déclaré dans les dépendances de développement ; les recettes le chargent depuis le projet. Installer aussi [Google Chrome](https://playwright.dev/docs/browsers#google-chrome--microsoft-edge) sur la machine : les recettes utilisent `channel: 'chrome'`, et l'installation npm ne télécharge pas ce navigateur.

`--set village-pages` reprend seulement les quatre parcours à plusieurs pages. La cadence se vérifie séparément avec `--set performance` : cette mesure exige un GPU sous 30 %. Les parcours fonctionnels continuent quand le GPU est occupé et consignent sa charge dans leur rapport.

Les sorties vont par défaut dans un dossier unique sous `/tmp/jelly-recettes/`, avec captures, journaux et `results.json`. Passer `--out <dossier>` pour conserver explicitement une recette. Le [bilan des finitions](docs/verification/finitions-bilan-2026-10-18/README.md) réunit les commits, les mesures et les limites.

## Jouer au village

**Le jeu seul** s'ouvre sur **/apps/game/** (plan 019) : le village plein écran, joué directement avec le fantôme bleu, sans la barre d'outils de l'éditeur. Échap ferme les panneaux sans quitter le personnage, et Retour arrière ne supprime rien. La racine **/** reste l'éditeur. Les deux pages partagent la même sauvegarde, meubles posés compris (module `world`), et le même brouillon de composition.

Le premier lancement ouvre le village bonbon : incarne le fantôme bleu, ramasse des trouvailles, parle aux voisins, vends à la pâtisserie et achète à la boulangerie. La halle permet de fabriquer meubles et outils. Canne face à la rivière, filet près des lucioles nocturnes et pelle sur un éclat choisissent leur action selon le contexte. Le marché du dimanche et les lettres annoncent la vie du village.

**L'herbier de praliné.** Trois feuilles de biscuit restent visibles sur une berge sèche, près d'un arbre et devant le salon de thé. Approche-les et utilise Action pour les observer ; **Carnet** garde leurs dessins et les réunit en un indice. Observer ne prend aucune place dans les poches ; ramasser un spécimen reste facultatif. Une fois le dessin reconnu, le salon de thé offre un goûter à la noisette ou au cacao, puis un **cachet de feuille** à installer. Le cadeau attend au courrier si les poches sont pleines. Observations, premier goûter et cadeau survivent au rechargement et aux changements de jour. Hors saison, le carnet ouvre une promenade souvenir sans changer l'heure du document ni la date du village.

**La promenade du givre.** En hiver, des cristaux apparaissent sur les vitrines de la boulangerie, de la pâtisserie et du salon de thé. Observe leurs branches et compare deux motifs dans **Carnet → Givre**. Deux étoiles identiques mènent au salon, pour un cacao chaud ou une lanterne à allumer, puis une **lanterne givrée** à exposer. Le troisième cristal est facultatif. Les étapes sont sauvegardées séparément ; les poches pleines ne bloquent pas le parcours et le cadeau peut attendre au courrier. Hors hiver, le carnet permet de lancer la promenade souvenir puis de revenir à la saison du village, sans toucher au document ni à l'horloge. [Parcours et vérifications](docs/verification/givre-2026-10-24/README.md).

**E ou Entrée** pendant Incarner : Action. **I** : Poches. Au doigt, le bouton Action indique le geste. Depuis un meuble des poches, Installer ouvre la grille : flèches ou boutons, **R** pour tourner, **Entrée** pour poser, **Échap** pour annuler. Ranger rend le meuble ; annuler/refaire conserve les quantités. Les seize meubles ont des enveloppes de collision simples ; l'arche n'a pas d'ouverture physique.

Les pépites, poches, amitiés, recettes, carnet, courrier et meubles posés restent dans ce navigateur, dans la base IndexedDB `jelly-save`. Au premier lancement, une ancienne sauvegarde `jelly-village-v1` y est reprise ; l'ancienne clé reste intacte. **Village → Exporter ma sauvegarde** donne un fichier à garder ; **Importer une sauvegarde** remplace tout le village par celui du fichier, meubles compris, et l'annulation ne revient pas en deçà de l'import. Si le navigateur ne peut pas enregistrer (lecture du stockage en échec, stockage bloqué, sauvegarde d'une version plus récente), la bannière affiche **Non sauvegardé** et rien n'est écrasé. Avec deux onglets ouverts, l'onglet qui enregistre le premier continue ; l'autre affiche **Modifié dans un autre onglet** et n'enregistre plus jusqu'à son rechargement. La journée change à **5 h locale**. **Heure réelle**, dans Décor, suit l'heure locale en direct ; l'heure enregistrée dans la composition sert aux exports. Village règle l'ambiance et **Moins de réflexes**, qui élargit la fenêtre de pêche. Les boules tombées des arbres survivent au rechargement ; les objets volontairement jetés restent dans la session.

Le brouillon, les fichiers et le **lien de partage** emportent les meubles installés et les habitants. La progression privée du propriétaire n'est pas transférée. Enregistrement, relecture et export suspendent les actions du village ; la vidéo conserve les habitants présents à l'arrêt.

Le téléphone simulé et le parcours continu au clavier sont vérifiés. **Mesure du 28 octobre** (`review-village-performance --balanced`, Chrome visible sur Mac, machine chargée) : dix habitants dehors, p95 de 17,7 ms de jour et 17,6 ms de nuit, sous le seuil de 20 ms ; pas de mesure sur téléphone réel. *Historique, 24 octobre, avant la phase 1 :* p95 de 18,3 à 18,7 ms avec trois habitants en Auto/Équilibrée et deux en Éco. Le placement de l'herbier utilise un Worker : le village s'affiche et répond pendant le calcul, puis les feuilles apparaissent à leurs positions validées. Les entrées/sorties animées par les portes et les portraits des ressources restent à compléter. État, captures et limites : [placement en arrière-plan](docs/verification/herbier-placement-2026-10-24/README.md) ; [qualification de l'herbier](docs/verification/herbier-praline-2026-10-23/README.md) ; [bilan historique du village](docs/verification/village-bilan-2026-10-22/README.md).

## Utilisation

- La barre centrée en haut regroupe annuler/rétablir, **Toucher** et **Incarner**, Rebondir, cadrage, pause, aide et réglages. Sur téléphone (≤ 800 px), elle ne garde qu’Annuler, Rétablir, Toucher, Incarner et Pause, sans défilement ; Rebondir, Tout cadrer, Revenir au départ, Aide et Réglages passent dans le menu **Plus** (et Rétablir aussi sous 360 px).
- **Clic droit** sur une forme ou un obstacle (ordinateur) : il est sélectionné, et ses couleurs s’ouvrent à côté du pointeur. Le changement s’annule.
- **Réglages grand public.** Le panneau Lumière s’appelle **Décor**. Le moteur, le laboratoire, les mesures, le Debug et les scènes de test n’apparaissent qu’en **mode développeur** : interrupteur « Outils de développement » en bas de l’aide complète, ou `?dev=1` dans l’adresse (`?dev=0` les masque pour la visite). Une composition déjà en laboratoire propose « Revenir au moteur standard ».
- **Indices.** Une bulle courte apparaît une seule fois, au bon moment : rester immobile 6 s, passer une seconde devant le canapé, nager 2 s, lancer trois fois sans jamais poser, sélectionner une mascotte, entrer pour la première fois dans la ville pendant Incarner. Après 40 s dans la ville de jour, un indice propose **Décor → Nuit**. **Mascotte → Indices** les coupe.
- **Chimère.** Une lettre ou une goutte restée collée à une mascotte pendant 1,5 s, sans être étirée, devient une partie d’elle. Elle est portée dans son repère : elle la suit quand elle marche, saute ou se fait lancer, et tourne avec elle ; le col de fusion s’épaissit. Tirer fort la lettre avec Toucher (au-delà de 3,5 cm) l’arrache. Une partie greffée devant le visage glisse sur le côté. La chimère heurte les murs et les meubles d’un seul bloc. Elle est **enregistrée dans la composition** (`graftedTo`) : une greffe qui se fait toute seule devient une étape d’annulation (« Devenir une chimère »), et elle survit à la sauvegarde, à l’export et au rechargement. La fusion coupée l’empêche.
- **Vidéo.** **Export → Vidéo → Filmer la scène** enregistre le canevas en direct (WebM, 30 i/s, jusqu’à 15 s) pendant que tu joues ; une pastille affiche le temps et Arrêter, puis un aperçu propose Partager (si disponible) ou Télécharger `jelly-video.webm`. Le débit est de 3 Mbit/s en Éco, 6 Mbit/s sinon. L’interface n’apparaît pas dans la vidéo.
- **Menus en verre liquide.** La barre, les menus, les panneaux, l’aide et les bulles ont une teinte claire floutée, assez dense pour rester lisible, avec un reflet et un liseré. Ils s’ouvrent avec un petit rebond de gelée, et les boutons s’écrasent à l’appui. Ils deviennent opaques et sans flou en qualité Éco résolue (même en Auto), sans flou disponible ou si le système demande moins de transparence ; aucune animation en mouvement réduit.
- **Défis du salon** (panneau Mascotte) : devenir une chimère, monter sur le canapé, atteindre le dossier, grimper sur la table, plonger depuis le canapé, grimper jusqu’en haut du mur, avaler une lettre, nager six secondes cumulées, sortir de l’eau par la margelle et surfer une vague (au moins 4 mm de remontée en 0,4 s, à flot, en Houle ou Tempête). Ces dix défis sont validés par la vraie physique, avec la mascotte incarnée et en direct seulement (jamais en relecture), et fêtés par la mascotte. Le compte reste dans ce navigateur ; « Recommencer les défis » l’efface. Au dixième : bannière de réussite et 24 confettis, absents en mouvement réduit. La Mini-ville a quatre défis séparés : escalader la tour, traverser les deux ponts, se baigner dans la fontaine et admirer la statue la nuit. Ce dernier demande trois secondes incarné, à terre sur la place entre 21 h et 5 h, en direct. Il y a donc quatorze défis au total.
- **Jouer d’abord.** Une flèche ou ZQSD, sans clic préalable, fait marcher la mascotte sélectionnée (sinon la première) : la scène passe en Incarner, et reprend la lecture si elle était en pause. Un champ, un curseur, un menu ou une liste gardent leurs flèches ; un bouton de la barre, non. Toucher une forme pendant Incarner revient à **Toucher** et commence le geste. Sur ordinateur, le panneau Incarner se réduit à une ligne de rappel ; un stick apparaît avec un écran tactile. Plus tu le pousses, plus elle avance vite ; au bord elle court. Relâcher l’arrête. Sauter reste à droite, les directions restent accessibles au clavier et aux lecteurs d’écran.
- **La démo démarre dans la Mini-ville** : le fantôme attend sur la place, devant le mot JELLY disposé en arc autour de la fontaine. Un brouillon local, s’il existe, reprend sa composition. `?decor=salon` (ou `candy`, `salon-pool`, `pool`, `wood`, `ceramic`, `plain`) ouvre une première visite dans un autre décor.
- **Décor**, à côté d’Incarner (dans le menu Plus sur téléphone), choisit le lieu et **l’heure de la journée** : Matin, Midi, Soir, Nuit, ou un réglage fin de 0 h à 24 h. Tab entre sur le choix actif, les flèches parcourent le groupe, Début/Fin vont aux extrémités et Entrée/Espace choisit ; Échap ferme et rend le focus. Les choix validés sont annoncés. Sur téléphone, le panneau est fixé en bas avec des cibles de 44 px. Un geste sur le curseur forme une seule étape d’annulation ; l’heure est enregistrée dans la composition. L’aide explique ces réglages. À l’aube et le soir, le soleil descend, se réchauffe et allonge les ombres. La nuit, une lune bleutée prend le relais, les cartes de nuit éclairent la ville et la rivière, les vitrines et les globes s’allument, et la **statue du fantôme rayonne de l’intérieur**. Éco conserve cette lumière cuite et les émissifs, et retire la lumière ponctuelle de la statue et les halos au sol.
- **Changer de lieu** replace les objets menacés par l’eau, les murs ou le bord sur le support sec libre le plus proche. Les lettres gardent leur ordre et leur écart quand la place le permet, et une greffe suit son hôte. L’accueil intact reprend sa disposition lisible propre au décor. Une seule annulation restaure le lieu et les positions.
- **Mesures**, en mode développeur : 1, 4 puis 8 personnages, 2 s de chauffe et 60 s par effectif. En ville, le banc garde l’heure de la composition ; ailleurs, il utilise le bassin en Houle. Le JSON reste local. Les vues téléphone simulées sur le Mac ne remplacent pas une mesure sur appareil ; à huit personnages, le p95 de ville reste autour de 67 ms même en Éco (voir le bilan).
- Les compositions peuvent aussi démarrer dans un salon miniature posé sur un plancher en bois à larges lames : canapé sauge, fenêtre, plante, lampe. Le bassin d’eau et la Petite famille reposent aussi sur ce plancher. **Réglages → Lumière → Sol et décor** permet de choisir Salon, Salon avec bassin d’eau, Céramique, Plancher en bois, Travertin crème ou Bassin d’eau. Le travertin remplace automatiquement l’ancien plateau gris dans les scènes Minéral. Le décor et son cadrage s’annulent ensemble ; les créations déjà enregistrées conservent leur choix de sol.
- **Ajouter → Texte** permet de saisir puis valider un texte. **Goutte** et **Mascotte** ajoutent des objets en gelée ; **Bloc** et **Rampe** sont des obstacles solides. La mascotte sourit et cligne des yeux.
- **Ajouter → Forme du personnage** propose Mochi, Nuage, Lapin, Étoile et Petit fantôme, ainsi que la goutte d’origine. Le panneau **Mascotte → Forme du personnage** transforme le personnage sélectionné et conserve son visage, sa couleur et sa matière. La scène **Petite famille** présente les cinq nouvelles formes. Les silhouettes suivent les cages de déformation, les contacts, les bulles et les fichiers de composition ; leurs changements s’annulent et se rejouent dans les clips.
- **Réglages → Scènes → Mini-ville** (ou Décor → Mini-ville en sucre) : une petite ville en sucre, aux proportions d’Animal Crossing : les maisons font environ trois mascottes de haut et les rues sont larges. On y trouve une rivière rose en S dont chaque bief a son courant, et deux ponts en réglisse. Les maisons ont des toits en chocolat ou en fondant : une mascotte collante **escalade leurs murs et marche jusqu’au faîte**. Il y a aussi une boulangerie, une pâtisserie, un salon de thé, une halle sous laquelle on passe, et une **tour de l'horloge qu'on escalade**. Sur la place, une fontaine où l'on patauge, surmontée d'une **statue du fantôme en sucre translucide lumineux** (subsurface scattering approché dans le shader, sans passe supplémentaire). Le modèle se régénère avec `scripts/build-town.py`, à partir de `assets/town/layout.json` écrit depuis `src/physics/town-layout.ts`. Sa lumière d'aspect GI (occlusion du ciel, rebonds colorés, et la teinte locale des reflets des gelées) est cuite dans Cycles par `scripts/bake-decor.py --decor town --with-night`, à relancer après chaque `build-town.py` : `npm test` le rappelle.
- **Réglages → Scènes → Rivière rose** (ou Décor → Rivière de bonbons) : un diorama en sucre modélisé dans Blender. On y trouve un socle crème, un canal d’eau rose qui coule, un pont en réglisse (8 planches, 2 rambardes, 4 poteaux en sucre d’orge), deux arbres en barbe à papa et des bonbons gélifiés. Les mascottes et les lettres **marchent dans l’eau** : elles y avancent freinées, et le courant les emporte vers l’aval. Avancer contre la berge les fait sauter dehors. Le pont se traverse à sec, et on nage dessous. Le modèle se régénère avec `scripts/build-candy.py` à partir de `assets/candy/layout.json`, écrit depuis `src/physics/candy-layout.ts`, qui fournit aussi les dimensions de la physique. Recuire ensuite ses cartes de jour et de nuit avec `scripts/bake-decor.py --decor candy --with-night` ; la nuit, les quatre poteaux portent des globes chauds.
- **Ajouter → Bassin d’eau** installe un bassin ovale en céramique ivoire et conserve les objets de la composition. Dans le salon, le bassin s’installe au milieu de la pièce, juste devant le canapé (la pièce recule de 5 cm) : on peut y plonger depuis l’assise. **Réglages → Scènes → Plongeon au salon** place le fantôme sur le canapé et un mochi dans l’eau. **Réglages → Scènes → Au fil de l’eau** ouvre une scène avec trois compagnons flottants. Utilise **Déplacer** pour les déposer dans l’eau ou les faire glisser ; soulève-les au-dessus du bord pour les sortir. Les six formes de mascotte flottent, freinent dans l’eau et rencontrent les parois et le fond. Le bassin se sauvegarde, s’exporte et s’annule avec le décor ; il est disponible avec le moteur hybride. Les [captures et limites de vérification](docs/verification/basin-2026-10-14/README.md) documentent aussi l’eau et ses sillages.
- Dans **Réglages → Lumière → Sol et décor**, le bassin propose **Machine à vagues : Arrêt / Douce / Houle / Tempête**. Touche aussi le caisson ivoire pour passer au mode suivant ; la commande s’annule. Les vagues se propagent, se réfléchissent et font dériver les gelées ; **Malaxer** laisse un sillage. La pause fige l’eau, et le mouvement réduit plafonne la machine à **Douce**.
- **Réglages → Scènes → Grosses vagues** réunit trois mascottes et une lettre flottante. Dépose la lettre au-dessus d’une mascotte pour la lui faire avaler. Les crêtes suscitent joie ou frayeur ; **Sons de gelée**, dans Mascotte, règle aussi les sons d’eau. Voir la [recette de la machine à vagues](docs/verification/machine-vagues-2026-10-14.md) pour les mesures, captures et réserves visuelles.
- **Réglages → Scènes → Bain de lettres** : une mascotte flotte dans la houle avec le mot JELLY ; les lettres qui la touchent de face ou de côté sont avalées. Dans l’eau, elle barbote au repos et **Incarner** devient une nage (Espace fait un petit bond).
- **Réglages → Mascotte** réunit Incarner et Rebondir, le choix d’une mascotte et sa réaction actuelle, avec sa couleur et sa matière. Ajouter une mascotte la sélectionne et ouvre ce panneau. Incarner accompagne la mascotte sélectionnée ; pousse le stick tactile pour marcher, touche **Sauter**, puis **Terminer** pour revenir à l’édition. **ZQSD** ou les flèches déplacent la mascotte, **Maj** la fait courir, **Espace** la fait sauter et **Échap** quitte le mode. Avance contre l’assise du canapé, la table ou la margelle du bassin : la mascotte saute dessus ; Espace atteint les accoudoirs et le dossier. Le mobilier ne s’escalade pas. Avance contre les murs du salon, les blocs ou les poteaux pour grimper ; relâche pour rester collé, recule ou saute pour lâcher. Le matériau doit avoir un peu d’adhérence, et les murs du salon retiennent la mascotte sous leur bord. Dans l’eau, nage vers le bord pour te hisser sur la margelle. **Déplacer** pose un objet sur le meuble survolé au lieu de l’y enfoncer.
- Le visage suit la déformation du corps : joues discrètes, sourire ouvert et petite langue après un rebond ou un relâchement. Pendant la chute, son regard descend et sa bouche s’ouvre avant l’impact. Le panneau montre ses neuf expressions. La pause fige les réactions physiques et suspend les commandes ; l’accueil et les réactions de saisie restent visibles ; réduire les animations coupe le clignement et les mouvements de repos.
- L’humeur de chaque mascotte et la dernière visite restent dans ce navigateur. Elle te salue au retour, bâille après quatre heures et somnole plus vite le soir. **Réglages → Mascotte → Accueil au retour** désactive le salut. Voir la [recette R5](docs/verification/companion-2026-10-15/README.md).
- Pendant la saisie du texte de scène, elle suit le curseur. « Bonjour », « dodo », « miam » et le nom de sa forme déclenchent de petites réactions ; valider le mot la fait se pencher vers lui. **Réglages → Mascotte → Réactions au texte** permet de les couper. Sur mobile, Ajouter laisse le personnage visible au-dessus. Voir la [recette R6](docs/verification/lecture-2026-10-15/README.md).
- **Réglages → Scènes → Duo** propose une gelée bleue et un petit bonbon rose, avec deux recettes physiques distinctes. Colle-les longtemps : ils deviennent une **chimère à deux visages**. La seconde tête se place à côté de la première et regarde dans le même sens, et incarner l’une ou l’autre fait marcher toute la créature.
- **Réglages → Scènes → Passage étroit** place une mascotte devant deux poteaux. **Déplacer** permet de la presser entre eux, même en pause ; **Incarner** permet de traverser le passage en marchant. La peau se creuse aux contacts et regonfle en sortant. **Ajouter → Poteau** crée un obstacle cylindrique ; les blocs produisent aussi ces empreintes. La souplesse détermine la compression possible.
- **Toucher** remplace Déplacer et Malaxer. Pendant la lecture, glisser une forme l’attrape, l’étire et la lance (« Attraper la gelée »). Un appui long immobile (0,38 s, le curseur change) puis un glisser, ou Alt + glisser, la pose précisément ; en pause et pour les obstacles, glisser déplace toujours (« Déplacer un objet »). Maj-clic permet une sélection multiple ; cliquer le fond désélectionne. Un déplacement complet s’annule en une seule étape.
- La couleur et les réglages visent la sélection ; sans sélection, ils règlent les prochains objets.
- Échap annule un geste ou ferme le panneau. Retour arrière supprime une sélection, sinon la dernière lettre ; dans un champ, il reste une édition normale.
- Les commandes de Studio éditent un brouillon, sauvegardent localement et exportent la composition ou une image PNG.
- Cliquer le nom de la composition ouvre directement **Studio**. Sa liste **Objets** permet de rechercher une forme et de la sélectionner même lorsqu’elle est masquée. Maj-clic ajoute ou retire un objet.
- **Position** règle les coordonnées en centimètres et met la scène en pause. Pour une sélection multiple, le centre du groupe se déplace en conservant les écarts. Les alignements sont disponibles sur X, Y et Z.
- Hors des champs : **Cmd/Ctrl+A** sélectionne tout, **Cmd/Ctrl+D** duplique, **Cmd/Ctrl+S** sauvegarde le brouillon local et **Cmd/Ctrl+Maj+E** ouvre Export.
- La composition appliquée est sauvegardée automatiquement et reprise au rechargement dans ce navigateur. Un seul brouillon est partagé entre les onglets ; conserver les créations nommées dans la bibliothèque ou les exporter en fichier. Les vitesses instantanées et les champs non appliqués ne sont pas repris.
- L’ajout de texte annonce les caractères refusés et la place disponible avant validation. L’export PNG propose aussi le portrait **4:5**.
- Le laboratoire se choisit explicitement dans Lumière → Moteur. Trois objets maximum, sans mascotte, recettes Gelée/Sirop, domaine borné ; les recettes personnalisées doivent être remplacées explicitement avant le lancement.
- L’enregistrement repart de la composition initiale. La lecture et la capture utilisent les gestes horodatés. Le premier format d’animation est une archive de PNG et son manifeste, limitée à 256 Mio. La vidéo WebM (Export → Vidéo) est une capture en direct, distincte de ce clip déterministe ; aucun fond transparent n’est annoncé.

## Architecture et transmission

- [Contrat public et exemples](docs/contracts.md)
- [Lots UI bornés pour Grok](docs/grok/README.md)
- [Mécanique hybride et limites](docs/hybrid-physics.md)
- [Mesures, comparaison et capture](docs/diagnostics.md)
- [Laboratoire volumétrique](docs/laboratory.md)
- [État de livraison et qualification](docs/implementation.md)
- [Qualité des caractères et vérifications CPU/WebGPU](docs/verification/glyph-quality.md)
- [Comparaison produit et améliorations réalisées](docs/verification/improvements-2026-10-02.md)
- [Bassin d’eau : usage, rendu et vérifications](docs/verification/basin-2026-10-14/README.md)
- [Eau : rides, courant et reflets des rivières, de la fontaine et du bassin](docs/verification/eau-2026-10-24/README.md)
- [Mobilier sautable et bassin au salon](docs/verification/salon-bassin-2026-10-17/README.md)

L’interface passe par `src/app/index.ts`. Le runtime et les moteurs conservent la propriété de la physique, des shaders, des ressources GPU et des transactions. L’interface de référence permet de vérifier ces services ; les lots de finition Grok restent séparés.

## Modifier le salon et les décors

Le mobilier est modelé dans [assets/salon/salon.blend](assets/salon/salon.blend). [scripts/build-salon.py](scripts/build-salon.py) régénère ce fichier et le GLB embarqué (`src/assets/salon.glb`) avec Blender. Le plancher et le travertin emploient quatre cartes PBR 1K : couleur sRGB, normales OpenGL, rugosité et occlusion. Elles sont locales, filtrées par mipmaps et anisotropie, et libérées avec la scène. Les références et licences sont dans [THIRD_PARTY.md](THIRD_PARTY.md). Le sol porte le plan de contact physique ; sur chaque sol, les ombres de contact suivent les gelées et les obstacles, puis s’estompent pendant leurs sauts ou leur soulèvement.

```sh
job_id="$(portly temp '/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-salon.py' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

Le modèle fusionne le décor en treize meshes par matériau, sans textures externes.

Le diorama « Rivière rose » suit la même méthode :

```sh
job_id="$(portly temp 'node --experimental-strip-types scripts/export-candy-layout.mjs && /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-candy.py -- --previews && /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/bake-decor.py -- --decor candy --samples 128 --size 2048 --with-night --cpu' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

`--previews` rend aussi quatre vues de contrôle (face, profil, dessus, trois quarts). Le serveur MCP « blender » (mcp-for-blender, télémétrie désactivée) est déclaré pour Claude Code et Codex : ouvre Blender, puis clique **Start MCP Server**. L’extension BlenderKit est installée ; seuls ses actifs CC0 peuvent entrer dans le dépôt. Les captures et la validation sont conservées dans [docs/verification/salon-2026-10-02](docs/verification/salon-2026-10-02).


Le premier lot du pack **ville_bonbons_codex_DA_v2** ajoute la fontaine au nounours jaune, son support blanc et ses quatre filets d’eau, quatre lampadaires sucettes et une guirlande de cinq papillotes. La guirlande longe la place pour dégager la fontaine. La nuit conserve les accents rose et turquoise choisis pour l’application ; le nounours reste jaune. Le personnage jouable par défaut reste le petit fantôme.

Les lucioles se promènent en cinq grappes sur l’horloge de simulation. Avec « réduire les animations », les grappes glissent plus lentement, sans oscillation verticale, pulsation lumineuse ni étincelles de cheminée ; la pause arrête aussi cette promenade. La page locale `scripts/verify-town-night-gpu.html` vérifie leur déplacement dans les pixels rendus, en modes normal et réduit, en complément du contrôle CPU `verify-town-eco.ts`.

Ces ajouts ont leur modèle éditable dans `assets/town/town-da-v2.blend` et leur export léger dans `src/assets/town-details.glb`. Les dimensions communes sont dans `src/physics/town-art.ts`, copiées dans `assets/town/da-layout.json`. `scripts/build-town-art.py` reconstruit sa collection possédée `CB_GENERATED`, conserve les ajouts manuels et rafraîchit sa copie du décor d’origine. Le modèle et les atlas cuits existants restent séparés. Le rendu retire seulement les triangles des anciens éléments remplacés, en conservant les UV de l’atlas. Le nounours utilise une transmission PBR et une faible lueur simulant la diffusion interne.

```sh
job_id="$(portly temp 'node --experimental-strip-types scripts/export-town-art.mjs && /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town-art.py && /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/verify-town-art-blend.py' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

La **Mini-ville** est entièrement procédurale. Les dimensions partagées restent dans `src/physics/town-layout.ts`, en unités de plan ; `TOWN_SCALE` (1,8) agrandit la ville jouable (physique, eaux et groupe graphique), sans toucher au modèle ni à sa lumière cuite ; `export-town-layout.mjs` écrit leur copie JSON pour Blender. Le kit de maisons, les bâtiments signatures et les petits objets sont respectivement dans `candy_kit.py`, `town_signatures.py` et `town_props.py`. Depuis la racine du worktree :

```sh
job_id="$(portly temp 'node --experimental-strip-types scripts/export-town-layout.mjs && /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build-town.py -- --previews --cpu-previews' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
job_id="$(portly temp '/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup assets/town/town.blend --python-exit-code 1 --python scripts/verify-town-roofs.py' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
job_id="$(portly temp '/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/bake-decor.py -- --decor town --samples 128 --size 2048 --with-night --cpu' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
job_id="$(portly temp 'node scripts/review-ville.mjs http://127.0.0.1:5286/' --path "$PWD" --timeout 30m)"
portly wait "$job_id"
```

`--previews` produit les trois vues générales et les gros plans ; `--view trois-quarts,dessus,place` limite le rendu aux vues générales. `--cpu-previews` utilise Cycles CPU pour une recette fiable sans concurrence avec Chrome. La statue translucide et les eaux sont créées par Three.js à l’exécution et se vérifient dans Chrome. Ces rendus de contrôle restent distincts des atlas de lumière et de leur validation dans Chrome. Cuire jour et nuit dans le même passage garde leurs UV identiques ; l’ancien `bake-town.py` reste compatible. `--cpu` évite le crash du cache Metal observé sur cette installation. Les prévisualisations vont dans un dossier temporaire, sauf `--out <dossier>` explicite.

Les exports ville et rivière utilisent **Draco local** (niveau 6, positions 14 bits, normales 10 bits). `npm run build` copie les décodeurs de Three.js dans `public/draco/` ; `verify-dist` vérifie leurs octets, les chemins relatifs et les poids. Aucun CDN ni actif externe n’est requis pour ces modèles. La ville finale compte **107 550 polygones sources, 14 meshes et 1 399 432 octets de GLB, UV de lumière compris** ; budgets : 120 000, 16 et 2,5 Mo. Les 198 sondes de toiture mesurent un écart maximal de 1,5001 mm au plan physique, sous la tolérance de 2 mm.

Les recettes détaillées du [plan 014](plans/014-codex-mini-ville.md) conservent les captures, les tests et les limites. La [recette finale X5](docs/verification/014-x5-recette/README.md) compare une et quatre mascottes, visite les cinq bâtiments signatures et vérifie au clavier toit, ponts et fontaine. Les [défis X4](docs/verification/014-x4-defis/README.md) ajoutent la tour, les deux ponts et le bain de deux secondes, avec des compteurs séparés dans Mascotte.


Recette X5 d’origine dans Chrome WebGPU (1280 × 860, profil Auto, trois fenêtres de 180 images après chauffe) : **p95 17,1 ms avec une mascotte, 18,6 ms avec quatre ; médiane 16,7 ms dans les deux cas**. Ces mesures et les réserves X2/X3 appartiennent aux recettes historiques. Le [bilan 015](docs/verification/015-bilan/README.md) conserve l’état précédant ces finitions ; le [bilan F0–F8](docs/verification/finitions-bilan-2026-10-18/README.md) donne l’état actuel, les cuissons de nuit, le poids de première visite et les limites mesurées.
