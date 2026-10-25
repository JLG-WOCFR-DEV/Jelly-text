# 017 — Habiter le village bonbon

23 octobre 2026. Suite à la demande : « continue à trouver des idées pour en faire un animal crossing du monde bonbon ».

**Statut : herbier de praliné et promenade du givre livrés ; autres pistes proposées.** Ce document prolonge le [plan 016](016-village-bonbon-codex.md). Deux tranches ont été implémentées à la demande du propriétaire : [praliné](../docs/verification/herbier-praline-2026-10-23/README.md), [givre](../docs/verification/givre-2026-10-24/README.md). Le cycle complet des quatre saisons, les histoires et la maison restent dans la feuille de route.

**Direction choisie par le propriétaire : la découverte, les saisons et les rituels quotidiens.** Ce choix réordonne la suite du village : on commence par les promenades et les changements du monde. La maison et les histoires longues des voisins viennent ensuite.

La promesse : à chaque promenade, remarquer un changement, découvrir un petit secret et retrouver un rituel que l'on aime. Au fil des visites, le village et ses habitants gardent des traces de nos découvertes.

Le [plan 018 — Les gestes et les rituels](018-gestes-et-rituels-bonbon.md) approfondit les lettres, le toucher, les sons et les greffes qui pourraient donner une forme propre à ces rencontres. Il complète les étapes ci-dessous.

## Ce qui existe et ce qui peut encore grandir

Lecture du code à `7557b38`, avant rédaction de ce plan :

| Base actuelle | Constat dans le dépôt | Prochaine différence perceptible |
| --- | --- | --- |
| Six voisins nommés, une maison et une personnalité chacun | [`residents.ts`](../packages/sim/residents.ts) ; jusqu'à trois dehors dans [`schedule.ts`](../packages/sim/schedule.ts) | Chacun a une petite histoire et reconnaît des événements vécus avec le joueur |
| Dialogues contextuels et amitié | [`lines.ts`](../packages/sim/lines.ts) combine cinq phrases par voisin avec six fins communes. Parler donne un cœur par jour ; les cadeaux peuvent encore faire monter l'amitié dans la même journée | De vraies conversations différentes, des souvenirs précis, une relation qui dure au-delà des cinq cœurs |
| Demandes quotidiennes | Réglisse demande toujours trois berlingots ; Guimauve demande parfois trois cristaux. Les demandes sont remises à zéro au changement de jour | Des services variés et des demandes acceptées que l'on retrouve après une absence |
| Récompenses d'amitié et courrier | Recette de fleur au seuil de trois cœurs ; objet `photo` commun à tous au seuil de cinq ; lettre quotidienne issue de deux textes principaux | Un cadeau identifiable par son auteur, puis une lettre liée à notre rencontre |
| Poches, récolte, pêche, lucioles, pelle, vente, boutique, atelier et seize meubles | [`items.ts`](../packages/sim/items.ts), [`activities.ts`](../packages/sim/activities.ts), [`economy.ts`](../packages/sim/economy.ts), [`catalogue.ts`](../packages/sim/catalogue.ts) | Des usages sociaux et des collections exposées dans le monde |
| Marché, fête, concours et pluie | [`events.ts`](../packages/sim/events.ts) et [bilan V7](../docs/verification/village-V7-2026-10-22/README.md). Le bilan décrit le concours comme une invitation sans classement | Chaque rendez-vous propose une action propre, puis laisse une trace visible |
| Meubles installables, historique et partage de composition | [`furnishing.ts`](../packages/sim/furnishing.ts), [`placement.ts`](../packages/world/placement.ts), [README](../README.md#jouer-au-village) | Un chez-soi et une carte postale que l'on peut faire visiter |
| Huit maisons dans le plan de ville, six affectées aux voisins | [`town-layout.ts`](../src/physics/town-layout.ts), [`residents.ts`](../packages/sim/residents.ts). `house-3` et `house-4` ne sont pas affectées à un habitant | Une maison du joueur et un lieu commun, sans agrandir d'emblée la carte |

Le [dernier état du plan 016](016-village-bonbon-codex.md#état) consigne la levée des réserves de performance après `dc6125c` : trois habitants et p95 de 18,2 à 18,4 ms dans les profils mesurés. Le README et le bilan initial conservent des mesures antérieures. Ces valeurs sont des résultats consignés, pas une nouvelle mesure faite pour ce document. Toute extension visible devra être mesurée à nouveau.

## Quatre directions à faire tenir ensemble

1. **Des voisins que l'on reconnaît.** Une histoire, des goûts et des souvenirs distincts pour chacun. Une conversation reste intéressante après avoir obtenu les récompenses.
2. **Un endroit qui devient le nôtre.** Maison, petit jardin, choix des matières, marques laissées sur les lieux communs. La progression se voit dans la scène.
3. **Des bonbons qui servent à jouer.** Une guimauve se prête à une sieste, le sucre cristallise, le biscuit porte un motif, la réglisse se noue. Chaque matière ouvre une action ou une histoire.
4. **Un rythme accueillant.** Le temps apporte des variantes et des rendez-vous. Une absence ne retire ni amitié, ni maison, ni collection ; une invitation manquée se repropose.

Le cadre d'inspiration est le foyer, la personnalisation et le bricolage décrits par [Nintendo](https://animalcrossing.nintendo.com/new-horizons/fr/create/). Les personnages, histoires et mécaniques ci-dessous sont des propositions pour Jelly Text.

## Priorité retenue : une promenade qui change avec le temps

### Une visite de cinq à dix minutes

1. **Regarder.** Une différence est visible dès l'arrivée : les arbres ont des feuilles de praliné, du sucre perle sur un lampadaire ou une petite trace apparaît près du pont. Elle donne envie d'approcher sans ouvrir de liste de tâches.
2. **Chercher.** Suivre une piste courte, observer un endroit sous une autre lumière ou comparer deux trouvailles. Un indice dans le monde et un indice lisible conduisent à la même découverte.
3. **Faire son petit tour.** Examiner son carré de jardin, pêcher une prise, regarder le courant ou prendre le goûter. Un ou deux gestes suffisent ; aucune série complète n'est requise.
4. **Garder une trace.** Ajouter une observation à son carnet ou exposer une découverte à la Bonbonthèque. Une légende et une date rappellent la promenade.
5. **Repartir avec une curiosité.** Une phrase ou un bourgeon annonce quelque chose à revoir. Le joueur peut aussi rester et explorer librement : le village ne devient pas vide après la récolte du jour.

Le carnet complète la collection actuelle par des observations : reconnaître une forme, voir un lieu changer, comprendre un indice. Il garde une page en cours entre les visites. Il ne se résume pas à un pourcentage d'objets rares à ramasser.

### Quatre saisons de confiserie

Les mois ci-dessous définissent un calendrier de jeu proposé pour le mode « Suivre l'année ». Ils ne représentent pas une météo réelle. Les quatre saisons sont conçues ensemble ; leur apparition visuelle et leur contenu seront qualifiés avant livraison.

| Saison proposée | Changement à voir | Découverte à faire | Petit rituel | Souvenir de saison |
| --- | --- | --- | --- | --- |
| **Fraise — mars à mai** | Les arbres portent quelques pétales de sucre rose ; des fleurs bonbon ont de nouveaux bourgeons | Retrouver trois silhouettes de pétales et découvrir quel arbre les porte | Regarder éclore une fleur de son choix | Une page de pétales et une petite presse à fleurs |
| **Citron — juin à août** | Des reflets jaunes animent les vitrines et de petites ombres apparaissent sur la rivière | Observer une prise acidulée ou le passage d'une ombre sous les deux ponts | Préparer une citronnade et choisir un coin frais | Une bouteille décorative et une carte des reflets |
| **Praliné — septembre à novembre** | Des feuilles de biscuit s'accumulent en quelques endroits ; les arbres prennent des accents caramel | Comparer les nervures de trois feuilles et suivre leur piste jusqu'au salon de thé | Composer le parfum de son goûter de promenade | Un herbier gaufré et un cachet en forme de feuille |
| **Givre — décembre à février** | Le sucre forme de petites étoiles sur les bords des fenêtres ; les lumières semblent plus chaudes | Reconnaître un motif de cristal puis le retrouver sur une autre façade | Éclairer sa petite lanterne ou boire un cacao | Une lanterne givrée et une page de cristaux |

Chaque saison renouvelle une observation, un rituel et une famille de souvenirs. Les ressources courantes restent accessibles. La rivière garde son niveau et ses passages ; le givre est un aspect de surface, sans nouvelle collision ni gel de l'eau implicite. En Éco et en mouvement réduit, motifs fixes et descriptions remplacent les particules et les animations.

**Promenade du givre livrée le 24 octobre 2026.** Deux étoiles à six branches sur les fenêtres de la boulangerie et du salon, un cristal différent à la pâtisserie, comparaison explicite dans le carnet, cacao ou lanterne, puis lanterne givrée installable. Les observations, le motif reconnu, le rituel et le cadeau persistent séparément. La promenade souvenir dispose d'un retour à la saison courante. Les positions d'observation sont qualifiées en arrière-plan, y compris après aménagement. [Tests, captures et mesures](../docs/verification/givre-2026-10-24/README.md).

Les découvertes saisonnières reviennent et restent explorables dans une **promenade souvenir**, choisie depuis le carnet. Le calendrier réel met une saison à l'honneur, sans imposer d'attendre une année pour finir une collection. Cette promenade doit préserver le document local et avoir un retour explicite. Ses objets uniques sont enregistrés une seule fois ; rejouer une scène sert au plaisir d'observer, sans crédit quotidien supplémentaire.

### Trois échelles de rendez-vous

| Rythme | Occasion proposée | Ce qui reste après une absence |
| --- | --- | --- |
| **À chaque visite** | Un détail à observer, sa plante à regarder, un court échange sur le temps qu'il fait | Le carnet et les découvertes déjà faites ; aucun compteur de jours consécutifs |
| **Chaque semaine** | Le marché du dimanche existant, enrichi d'un échange de graines ou d'un conseil de découverte ; un goûter de quartier à jour annoncé | L'invitation est reproposée. Le cadeau important a une autre voie d'obtention |
| **Au fil des saisons** | Nouvelles observations, petite fête préparée ensemble et une page de carnet à compléter librement | Les pages entamées restent ouvertes ; les scènes passées se revisitent |

Le marché possède déjà un jour fixe ; la fête actuelle est issue d'une graine et n'est pas un rendez-vous hebdomadaire régulier. Si un nouveau goûter est annoncé pour un jour donné, sa règle doit être calendaire et stable. Une surprise aléatoire peut s'y ajouter.

Pour les joueurs qui viennent toujours à la même heure, proposer une promenade à l'aube, au soir ou de nuit sans modifier l'horloge de l'appareil. L'heure réelle reste un choix ; les découvertes essentielles ont un accès à toute heure ou une scène rejouable. Une même découverte ne redonne pas son cadeau quand on change simplement l'heure ou l'ambiance.

### Première tranche recommandée : « L'herbier de praliné »

**Livrée le 23 octobre 2026.** Trois feuilles procédurales, carnet avec nervures réunies, goûter à deux parfums et cachet installable. Les étapes persistent séparément ; observer fonctionne avec les poches pleines, le cadeau peut attendre au courrier et la promenade reste accessible hors saison. Qualification : 117 assertions, `npm run check`, parcours Chrome au clavier et au doigt, profils jour/nuit. [Preuves et limites mesurées](../docs/verification/herbier-praline-2026-10-23/README.md).

**Optimisation du 24 octobre :** placement initial et recalculs isolés dans un Worker, avec rejet des réponses obsolètes et fermeture explicite. Le village reste utilisable pendant la qualification des emplacements. [Tests du chargement](../docs/verification/herbier-placement-2026-10-24/README.md).

On commence dans la ville existante, pendant la saison mise à l'honneur au moment de cette conception. Dragée remarque qu'une feuille de biscuit porte une marque étrange. Une feuille est visible près d'une berge sèche, une autre sous un arbre, la troisième près du salon de thé. Leur ordre est libre ; chaque emplacement doit rester atteignable malgré les meubles installés.

Le joueur approche une feuille, l'observe ou la ramasse, puis compare sa nervure avec les pages de son carnet. Les trois dessins conduisent à un petit motif commun en forme de tasse. Au salon de thé, ce motif ouvre un goûter de découverte et donne un cachet de feuille à exposer ou à utiliser plus tard. Les trois observations, le goûter et le cadeau sont sauvegardés séparément ; fermer l'onglet ou passer au lendemain ne recommence pas l'histoire.

Après la conclusion, les feuilles restent examinables et les variantes quotidiennes changent leur couleur ou leur commentaire. Il est encore agréable de faire le tour, même après avoir obtenu le souvenir. Dragée fournit un indice si on le souhaite ; sa présence dehors n'est pas obligatoire pour commencer ni terminer le parcours.

**Ce que cette tranche doit démontrer :** un changement visible dans la ville, une recherche compréhensible, un rituel au bout de la promenade et une trace persistante. La preuve comprend une visite au clavier et au doigt, un rechargement au milieu de la piste, un changement de jour, des poches pleines et une visite en Éco sans particules. Le carnet permet d'observer sans prendre l'objet ; le cadeau peut attendre au courrier. Répéter la promenade ne duplique pas le souvenir.

**Raccordement au temps existant.** Dériver la saison du jour du village, qui bascule à 5 h locale dans `clock.ts`, plutôt que de changer la saison à minuit pendant qu'une journée de jeu continue. Les observations validées vivent hors des compteurs quotidiens remis à zéro par `VillageStore.rollover`. La graine quotidienne fait varier les détails ; elle n'efface ni l'herbier ni un parcours accepté.

## Vingt idées, avec leur apport et leur coût

Les tailles sont relatives au dépôt actuel : **petit** = surtout données et logique ; **moyen** = logique, présentation et quelques assets ; **grand** = nouveau lieu, changement de format ou plusieurs systèmes. Ce ne sont pas des estimations en jours.

| Id | Idée et moment de jeu | Apport par rapport à l'existant | Taille / ordre |
| --- | --- | --- | --- |
| N01 | **Les petits souvenirs.** Réglisse reparle du banc posé ensemble près du goûter ; Guimauve garde le souvenir d'une première boule de barbe à papa offerte | Relier dialogue, cadeau et aménagement à des faits persistants, avec leur auteur et leur lieu | Moyen · après la première promenade ; persistance des observations dès le départ |
| N02 | **Des services de voisinage.** Retrouver un moule égaré, porter une invitation, montrer une trouvaille, choisir l'emplacement d'un goûter | Remplacer la répétition de deux demandes par plusieurs gestes et des suites courtes | Moyen · ensuite |
| N03 | **Six histoires à petits pas.** Dragée cherche qui allume les lucioles ; Berlingot prépare une exposition dont il prétend ne pas avoir besoin d'aide | Donner une motivation durable à chaque personnalité | Moyen · après N01–N02 |
| N04 | **Les conversations entre voisins.** Praline propose une promenade à Caramel ; il négocie une pause à chaque arbre. On peut écouter ou participer | Montrer des relations qui existent aussi entre habitants | Moyen · ensuite |
| N05 | **Des cadeaux signés.** Photo de Réglisse, recette annotée par Guimauve, petit souvenir de Praline | Distinguer les cadeaux aujourd'hui génériques et reconnaître leur provenance dans les poches, le courrier et le décor | Moyen · avec les histoires de voisins |
| N06 | **Sa porte et son perron.** Choisir `house-3` ou `house-4`, poser sa plaque, changer le glaçage du toit et aménager son entrée | Donner un lieu d'appartenance avant de créer des intérieurs | Moyen · après les premiers cycles de découverte |
| N07 | **Une maison en boîte de biscuits.** Entrer dans une pièce en coupe, déplacer quelques meubles, choisir papier en sucre et sol gaufré ; inviter un voisin | Ajouter la vie à l'intérieur et les visites à domicile | Grand · après N06 |
| N08 | **Le jardin de confiseur.** Planter menthe en sucre, fraise gélifiée et fleur de sucre ; essayer des combinaisons de couleurs | Faire pousser quelque chose que l'on a choisi, plutôt que récolter uniquement des objets quotidiens | Moyen · prioritaire ; premier carré accessible sans posséder une maison |
| N09 | **Le goûter que l'on prépare.** Une base, un parfum et une finition donnent un petit dessert que l'on sert ou offre | Donner une destination aux ingrédients en plus de la vente et du mobilier | Moyen · prioritaire parmi les rituels ; cadeaux signés N05 ensuite |
| N10 | **Les empreintes de biscuit.** Tampons de feuilles, spirales ou petits fantômes sur des dalles décoratives ; motif assorti sur une enseigne | Personnaliser les chemins et les abords avec une grammaire visuelle propre au bonbon | Moyen · ensuite |
| N11 | **Le chantier du quartier.** Monter ensemble un coin à goûter au salon de thé : nappe, lumière puis service de tasses | Faire apparaître un équipement collectif utile et reconnaissable, avec des contributions des voisins | Moyen · avec les rendez-vous de quartier |
| N12 | **La Bonbonthèque en vitrine.** Déposer une première découverte dans une vitrine publique ; Dragée ajoute une observation et les voisins s'arrêtent devant | Faire sortir la collection du panneau et remplir progressivement un lieu | Moyen · prioritaire pour le carnet, puis la vitrine |
| N13 | **Le courrier qui raconte quelque chose.** Réponse à un cadeau, croquis d'un coin aimé, invitation à revoir une découverte | Relier les lettres aux actions du joueur et permettre d'envoyer une réponse courte | Moyen · prioritaire pour les indices et invitations ; correspondance personnelle ensuite |
| N14 | **Le marchand de passage.** Un confiseur ambulant échange une couleur, un moule ou une histoire contre une trouvaille courante | Donner au marché une présence et un choix propres, au-delà du stock supplémentaire | Moyen · ensuite |
| N15 | **Le concours de pêche de Praline.** Choisir une prise à présenter, découvrir les prises fictives des voisins, obtenir un souvenir de participation | Jouer le concours déjà annoncé ; conserver un record personnel sans bloquer une récompense essentielle sur la victoire | Moyen · ensuite |
| N16 | **La fête que l'on prépare.** Fabriquer une lanterne, choisir la guirlande et allumer ensemble la place. Le lendemain, une lanterne reste en souvenir | Passer d'un événement de calendrier à une action commune avec un avant et un après | Moyen · après N11 |
| N17 | **La météo de confiserie.** La bruine fait perler les fleurs de sucre ; une matinée fraîche révèle des cristaux à observer ; Caramel commente l'odeur du cacao | Faire de la météo un sujet et une occasion de jeu. Les particules restent facultatives | Moyen · prioritaire dès la première promenade |
| N18 | **Les saisons de saveurs.** Fraise au printemps, citron en été, praliné en automne, sucre givré en hiver ; quelques variantes de jardin, objets et dialogues | Donner une identité au temps long. Les objets reviennent, les chapitres restent accessibles | Grand · direction prioritaire ; première tranche praliné puis cycle des quatre saisons |
| N19 | **Une excursion en boîte à bonbons.** Emprunter une petite barque pour un diorama séparé : verger acidulé, carrière de sucre ou berge de chocolat | Renouveler la découverte sans remplir davantage la ville principale | Grand · plus tard |
| N20 | **Les cartes postales à visiter.** Partager un cadrage, une courte légende et l'aménagement ; ouvrir la composition reçue comme visite, puis revenir à son village | Prolonger le partage existant avec une intention de visite et une protection explicite du brouillon local | Moyen à grand · avec les excursions, sans prérequis de maison ; aucun serveur requis pour ce premier périmètre |

## Les six habitants ont chacun un petit désir

Chaque histoire comprend une accroche, deux actions différentes et une conclusion visible. On peut refuser, reprendre plus tard et continuer de discuter après la conclusion. Les étapes dépendent des actions, pas d'une connexion pendant sept jours consécutifs.

| Habitant | Désir et petite contradiction | Deux moments à jouer | Trace et réplique de souvenir |
| --- | --- | --- | --- |
| Guimauve | Préparer une table où un nouveau venu se sente attendu ; elle pense qu'il faut toujours en faire trop | Choisir un petit goûter, puis décider ensemble de deux places à table | Un rond de serviette à notre couleur. « J'ai gardé ta place. Même quand il n'y a que deux miettes. » |
| Réglisse | Trouver le coin le plus tranquille du village ; il finit par y attendre les autres | Retrouver son moule perdu, puis lui proposer un banc parmi deux emplacements valides | Un petit panneau qu'il prétend avoir fait pour lui. « Le banc est libre. Enfin, j'avais gardé ce côté. » |
| Praline | Inventer une promenade que tout le monde puisse finir ; elle part toujours trop vite | Observer trois points du parcours, puis choisir une pause adaptée à Caramel | Une carte illustrée du tour, sans course imposée. « Aujourd'hui, mon record, c'est que tout le monde est arrivé. » |
| Berlingot | Organiser une exposition de motifs parfaits ; son préféré sera un biscuit de travers | Apporter un motif, puis choisir une place pour l'œuvre imparfaite | Le biscuit encadré avec une légende de son cru. « Cette asymétrie ? Naturellement, elle est intentionnelle. » |
| Caramel | Trouver le goûter idéal pour une sieste ; il découvre qu'il aime le préparer pour les autres | Comparer deux parfums, puis apporter une tasse au salon de thé | Un coussin brodé d'une miette. « J'ai cuisiné. Je mérite au moins deux petites siestes. » |
| Dragée | Comprendre où vont les lucioles le jour ; chaque réponse lui donne une nouvelle question | Observer une trace lumineuse, puis installer une petite vitrine d'observations | Un carnet avec notre premier dessin. « Tu te souviens de celle-ci ? Moi, je me pose encore la question. » |

Les souvenirs doivent citer un événement réellement enregistré. Si le banc a été rangé, Réglisse se souvient de la promenade et peut proposer de réinstaller un coin de pause ; il ne désigne pas un meuble absent. Les six phrases ci-dessus sont des exemples conditionnels, pas des répliques à tirer au hasard.

## Trois mécaniques qui donnent une identité au monde bonbon

### Le jardin cristallise

Un carré à planter est un décor possédé par le joueur. On choisit une graine et une couleur ; une arrosée fait apparaître le premier bourgeon. Les jours suivants, il prend une forme plus riche et produit une petite récolte, conservée jusqu'à la visite. Une absence longue avance jusqu'à l'état mûr et s'y arrête : pas de simulation de chaque journée manquée, pas de plante fanée, pas de stockage infini à récupérer.

Deux plantes voisines peuvent proposer une couleur nouvelle, annoncée par un indice lisible. Ce résultat reste obtenable par une recette connue : aucune collection ne dépend d'un tirage introuvable. La pluie ajoute un aspect perlé, mais n'est pas nécessaire pour pousser. Le premier prototype tient dans trois plantes et trois stades, avec une seule récolte en attente par carré.

### On compose un goûter pour quelqu'un

Une recette a trois choix lisibles : **base** (biscuit ou guimauve), **parfum** (fraise, citron ou cacao), **finition** (spirale ou éclats). On voit le résultat avant de consommer les ingrédients. Un voisin donne un indice de goût au cours d'une conversation ; le carnet garde ce que l'on a appris.

Le goûter se partage à une table ou s'offre. Un goût inattendu produit une réponse drôle et un souvenir, sans baisse d'amitié. Une seule attention quotidienne fait progresser la relation ; les échanges suivants restent possibles pour leur réaction, clairement annoncés comme tels. Les quantités, la rareté et le prix ne multiplient pas les cœurs. Cette règle concerne une évolution future : elle ne doit pas effacer les amitiés déjà gagnées.

Le premier prototype utilise les ingrédients existants et six associations écrites à la main. Les douze combinaisons théoriques (deux bases × trois parfums × deux finitions) n'exigent pas douze modèles 3D distincts : base, couleur et finition peuvent être assemblées à l'affichage.

### Le village garde les traces de ses fêtes

Un projet commun a trois étapes visibles. Pour le coin à goûter : table nue, table avec nappe choisie, puis table avec tasses et lumière. On choisit un style, on apporte une ressource courante, puis on reçoit un voisin. Les habitants fournissent une partie des accessoires ; le joueur n'a pas à financer seul tout le village.

Après la première conclusion, l'endroit sert aux conversations et aux goûters. Une fête peut y laisser une lanterne ou un fanion. On peut changer le style plus tard sans repayer le chantier. La première version aménage les abords du salon de thé existant, sans ajouter un bâtiment ni simuler davantage d'habitants.

## Parcours ultérieur : sept moments pour habiter le village

Ce parcours de maison et de voisinage vient après les premières promenades saisonnières ; il ne conditionne pas l'accès au carnet, au premier carré de jardin ou aux rituels quotidiens. Il peut se vivre en une ou plusieurs séances. Le prochain chapitre s'ouvre quand l'action précédente est terminée.

| Moment | Ce que l'on fait | Ce qui donne envie de poursuivre |
| --- | --- | --- |
| 1 — Ma place | Choisir une des deux maisons disponibles, sa plaque et une couleur de porte ; Guimauve laisse un petit mot | Le village a une adresse qui est la nôtre |
| 2 — Une attention | Découvrir un goût de Réglisse et l'aider à retrouver un objet reconnaissable | Sa réponse évoque notre rencontre précédente |
| 3 — Un coin à nous | Installer un banc ou un tabouret ; un voisin remarque ce choix | Un endroit commence à raconter une histoire |
| 4 — Ce qui pousse | Planter son premier carré ; choisir sa couleur et voir le premier bourgeon immédiatement | Une pousse attendra notre prochaine promenade |
| 5 — Le goûter | Préparer une association simple et inviter Guimauve | Un moment partagé, puis une lettre liée à ce moment |
| 6 — Le quartier | Choisir le style du coin à goûter et apporter une contribution au projet | Les voisins participent et le lieu change sous nos yeux |
| 7 — Notre souvenir | Recevoir les voisins, choisir une petite décoration souvenir, prendre une carte postale | On peut poursuivre leurs histoires, décorer et découvrir le reste à son rythme |

Exemple de visite courte après ces débuts : une lettre rappelle le goûter, le jardin a cristallisé, Caramel a apporté une tasse au chantier et Réglisse commente notre banc. Il y a quatre occasions de s'arrêter ; aucune n'est une liste à terminer pour préserver sa progression.

## Histoire de voisinage à reprendre ensuite : « Réglisse garde une place »

Elle doit relier **une rencontre, une action dans le monde, une modification du décor et un souvenir au retour**. Ajouter uniquement des phrases ne suffit pas à démontrer cette boucle.

1. Réglisse a perdu son moule en forme de feuille. Il décrit une berge sèche ; l'objet est placé à un point sûr atteignable, avec une apparence et une cible d'action identifiables. La demande peut être acceptée, laissée en attente ou refusée.
2. Le joueur le trouve et le rend. Réglisse donne un petit banc ou une recette avec les ingrédients nécessaires. Si les poches sont pleines, le cadeau rejoint le courrier en attente, comme les récompenses existantes.
3. Réglisse propose deux emplacements validés pour un coin calme. Le joueur choisit, ou installe lui-même le banc dans une zone valide. Aucun meuble déjà possédé n'est déplacé automatiquement.
4. Une fois le banc présent, Réglisse vient s'arrêter à côté pendant son créneau de promenade, en gardant la limite de trois habitants dehors. Se poser à côté suffit à cette première scène ; une animation d'assise demanderait une qualification physique séparée.
5. Lors d'une conversation ultérieure et après rechargement, il évoque le moule et le coin choisi. La lettre de remerciement et le cadeau portent son identité. Une fois l'histoire terminée, ses conversations continuent avec des textes propres à son caractère.

**Absence et reprise.** La demande acceptée persiste au passage de 5 h. Si le joueur revient quand Réglisse dort, il peut déposer le moule dans la boîte aux lettres et lire la réponse à sa prochaine ouverture ; pas besoin d'attendre un créneau nocturne précis. Un banc rangé suspend seulement la scène de rendez-vous. L'histoire ne se réinitialise pas.

**Preuve à rechercher lors de l'implémentation.** Parcours Chrome au clavier puis au doigt : accepter, quitter/recharger, changer de jour, retrouver et rendre le moule, recevoir le banc avec poches pleines puis le récupérer, choisir une place, revenir et entendre un souvenir exact. Une seconde remise du moule ne donne pas de second cadeau. Ranger le banc, annuler et refaire ne doivent ni dupliquer la récompense ni laisser une référence invalide. Tester aussi le retour pendant le sommeil du voisin.

## Raccordement à l'application

Ces contrats orientent les extensions futures. La première tranche ajoute déjà un sous-état `herbarium` versionné à la sauvegarde v1, conserve les anciennes données et protège les versions futures d'un écrasement. La progression reste privée ; seul le cachet installé fait partie de la composition partageable.

| Sujet | Contrat proposé |
| --- | --- |
| Progression privée | Dans la sauvegarde du village : histoires, demandes acceptées, souvenirs bornés, goûts découverts, cadeaux reçus et étapes de projet. Garder l'horloge et le stockage injectés |
| Souvenirs | Événements structurés, par exemple « moule rendu à Réglisse » ou « goûter partagé avec Guimauve », avec jour et références stables. Garder au plus douze souvenirs récents par voisin, plus les étapes uniques terminées |
| Aménagement partageable | Plaque, aspect de maison, carrés de jardin et meubles visibles dans le document de composition. Leur apparence doit être visible en visite sans importer l'amitié, le courrier ou l'inventaire du propriétaire |
| Jardin partagé | Partager l'apparence figée de la composition ; les dates de croissance et la récolte disponible restent privées. Un visiteur ne consomme pas la récolte du propriétaire |
| Une action, deux propriétaires | Récompenser un projet dépend à la fois du document et de la progression. Utiliser un identifiant d'étape unique et une réconciliation au chargement ; annuler une pose ne redonne jamais une récompense déjà reçue |
| Migration | Le validateur actuel reconstruit explicitement les champs de `VillageState` : ajouter une propriété sans l'y raccorder la perdrait. Définir une migration testée depuis v1 ; conserver pépites, poches, recettes, amitié et cadeaux en attente. Ne pas écraser une version de sauvegarde inconnue |
| Amitié existante | Préserver les cinq cœurs actuels. Les histoires et souvenirs ajoutent de la profondeur après ce seuil ; aucune remise à zéro pour ralentir artificiellement les anciens joueurs |
| Dialogues | Écrire des échanges distincts et vérifier leur sens dans chaque état. Une variation de ponctuation ou de fin de phrase ne compte pas comme une nouvelle conversation |
| Demandes réalisables | Choisir parmi les objets et actions réellement accessibles au joueur. Une demande rare propose un indice ou une alternative ; une demande acceptée persiste jusqu'à résolution ou abandon explicite |
| Temps de jeu | Conserver la bascule quotidienne à 5 h et le déterminisme. Les histoires avancent par actions ; aucune récupération rétroactive de centaines de jours manqués |
| Maison intérieure | Traiter N07 comme un nouveau lieu à concevoir : document, caméra, placement, retour et partage. Le salon actuel est une piste de réemploi à évaluer, pas la preuve que les intérieurs sont déjà disponibles |
| Charge de rendu | Garder au plus trois habitants actifs dehors, deux en Éco. Un visiteur remplace une présence ; les conversations à deux utilisent les habitants déjà actifs. Charger les nouveaux modèles à la demande |
| Accessibilité | Même résultat au clavier et au doigt ; les indices du moule, du jardin et des rendez-vous restent lisibles sans son, particules ni mouvement. La météo de jeu reste la même dans tous les profils ; Éco et mouvement réduit retirent uniquement ses effets visuels facultatifs |
| Enregistrement et partage | Conserver la suspension du jeu pendant enregistrement, relecture et export. Ouvrir une visite doit avoir un retour explicite vers son document local et ne pas fusionner les progressions |

La logique de souvenirs, de demandes et de jardin peut rester synchrone et déterministe. L'intégration d'Effect dans le service de comparaison ne justifie pas de l'étendre à ces règles pures ; ses usages éventuels concernent des opérations asynchrones avec ressources à libérer.

## Ordre conseillé et critères de passage

| Étape | Contenu | Ce qui prouve que l'on peut continuer |
| --- | --- | --- |
| A — Une promenade révèle quelque chose | N17, début de N18, carnet N12 et indices N13 à travers l'herbier de praliné | Le parcours relie changement visible, recherche, goûter et souvenir. Il reprend après une absence, fonctionne sans particules et conserve les anciens états de sauvegarde |
| B — Quatre saisons à explorer | N18 et les variantes d'observation de N12 | Chaque saison a son aspect, une découverte et un rituel. Les scènes passées sont rejouables ; changer de saison ne duplique pas les cadeaux |
| C — Les petits rendez-vous | N08 sans prérequis de maison, N09, N14 puis N15–N16 et N11 | Jardin, goûter, marché et fêtes ont un geste propre. Les invitations restent accueillantes ; les effets de N17 restent facultatifs |
| D — La découverte mène plus loin | N19 et cartes postales N20 | Une excursion apporte une observation nouvelle et permet de revenir à son village sans perdre le document ni la progression |
| E — Les voisins s'en souviennent | N01, N02, N05, N13 personnel, N04 puis N03 pour les six voisins | Les souvenirs citent des découvertes réelles ; l'histoire de Réglisse et les cinq autres ont des actions et conclusions distinctes |
| F — J'aménage mon chez-moi | N06, N10 puis N07 | On reconnaît son adresse et ses choix ; pose, rangement, historique et visite partagée fonctionnent. La maison prolonge les découvertes de saison |

À chaque étape avec code : tests ciblés sur les règles et migrations, recette Chrome sur le parcours entier, téléphone aux tailles existantes et vérification du clavier. Mesurer à nouveau les ajouts visibles avec le joueur et trois habitants, jour/nuit, ainsi que le chemin Éco. Utiliser Portly conformément à `AGENTS.md`. Le p95 de 20 ms reste un critère de la ville ; les nouveaux lieux doivent annoncer leur propre scénario de mesure.

## Questions à trancher par les premiers essais

- **Le monde a-t-il vraiment changé ?** À l'arrivée, une personne remarque-t-elle le détail de saison avant qu'un panneau lui dise où regarder ?
- **La recherche est-elle compréhensible ?** Peut-elle expliquer le lien entre les trois feuilles et la tasse, avec les indices disponibles et sans consigne orale ?
- **Le rituel reste-t-il agréable après la récompense ?** Observe-t-elle encore les feuilles ou prépare-t-elle un autre goûter une fois l'herbier conclu ?
- **Le souvenir est-il perçu ?** Faire relire à une personne la conversation après son retour et lui demander ce que Réglisse a retenu. Un compteur de répliques différentes ne répond pas à cette question.
- **La maison devient-elle un repère ?** Après avoir changé son perron, peut-elle retrouver sa porte sans marqueur permanent ?
- **Le jardin donne-t-il envie de regarder plutôt que de faire une corvée ?** Vérifier le retour après un jour et après un mois, avec le même accueil bienveillant.
- **Le goût appris sert-il à choisir ?** Montrer deux goûters possibles après une conversation : le joueur peut-il expliquer celui qu'il veut offrir ?
- **Le chantier raconte-t-il un effort commun ?** Faire identifier ce que le joueur et les voisins ont chacun apporté, puis vérifier que le lieu a un usage après sa construction.

Ces essais permettent de choisir les prochaines idées à approfondir. Ils ne sont pas remplacés par des tests automatiques de présence d'un bouton.

## Travail de cette passe

- Inventaire confronté au code actuel, aux plans 013–016 et aux bilans du village ; lecture de la capture de visite existante.
- Vingt pistes différenciées, six histoires, trois mécaniques de confiserie et une progression de sept moments proposées.
- Direction réordonnée selon le choix du propriétaire : découverte, saisons et rituels quotidiens. Quatre saisons, leur accès après une absence et une première promenade praliné décrits.
- L'histoire de Réglisse reste proposée pour la suite. Après la passe d'idées, l'herbier a été implémenté et qualifié : [bilan du 23 octobre](../docs/verification/herbier-praline-2026-10-23/README.md). Le reste de ce plan décrit les étapes à venir.
