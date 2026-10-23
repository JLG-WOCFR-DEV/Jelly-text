# 018 — Les gestes et les rituels du village bonbon

23 octobre 2026. Complément au [plan 017 — Habiter le village bonbon](017-vivre-au-village-bonbon.md).

**Statut : propositions et scènes écrites.** Aucun des nouveaux parcours décrits ici n'est implémenté. Le plan 017 reste la feuille de route des habitants, de la maison et de la progression ; ce document cherche les gestes qui donneraient au village la personnalité de Jelly Text.

**Priorité choisie : découverte, saisons et rituels quotidiens.** Le nouvel ordre d'essai ci-dessous suit cette direction. Les activités accompagnent les promenades saisonnières ; elles ne supposent plus de commencer par une histoire de voisinage ou de posséder une maison.

Une bonne petite activité laisse deux souvenirs : ce que l'on a senti sous les doigts, puis ce qu'un voisin en a fait. Elle commence dans le monde, se termine dans le monde et reste plaisante une fois la récompense reçue.

## Les possibilités déjà présentes

Constats tirés du code à `7557b38`, sans nouvelle qualification de performance :

| Possibilité actuelle | Source | Ce qu'elle ne prouve pas encore |
| --- | --- | --- |
| Un caractère inséré devient un objet ; alphabet français explicite et paramètres de matière | [`scene.ts`](../src/app/scene.ts), [`types.ts`](../src/app/types.ts), [`glyphs.ts`](../src/sdf/glyphs.ts) | Une enseigne attachée à une maison ou un mot offert à un voisin reste à concevoir |
| Pression, caresse et attirance de surface ; adaptation au mouvement réduit | [`gel-touch.ts`](../src/gel-touch.ts) | Une empreinte libre persistante n'est pas représentée dans le format actuel du document |
| La hauteur et le tremblement d'un son suivent taille et souplesse | [`jelly-sound.ts`](../src/jelly-sound.ts) | Un instrument accordé et une mélodie enregistrable sont de nouvelles fonctions |
| Une lettre greffée appartient à une mascotte dans la composition | [`types.ts`](../src/app/types.ts), [`chimera-sync.ts`](../src/runtime/chimera-sync.ts) | Attribuer une broche au joueur, la ranger et la retrouver après une visite nécessite une règle de jeu |
| Les lettres peuvent être avalées ; six lettres au plus sont gardées dans une mascotte | `EatenLetter` et `MAX_EATEN` dans [`types.ts`](../src/app/types.ts), [README](../README.md#utilisation) | Un objet de quête confié à ce mécanisme pourrait être remplacé. Une nouvelle activité ne doit pas dépendre de sa conservation physique |
| Rivière, courant, ponts, escalade et défis de promenade | [`town-layout.ts`](../src/physics/town-layout.ts), [`challenges.ts`](../src/services/challenges.ts), [README](../README.md) | Le trajet d'un courrier flottant n'a pas été qualifié ; les défis existants ne constituent pas une vie sociale |

Le document de composition garde des objets, des paramètres, des positions et des greffes. Le choix d'une matière peut donc durer ; conserver arbitrairement chaque déformation réalisée pendant une séance serait un travail distinct.

## Six activités qui prolongent cette matière

### G01 — Offrir un mot qui a notre allure

À la halle, choisir une intention : **MERCI**, **SALUT**, **DOUX**, ou un petit mot personnel pris en charge par l'alphabet. Les lettres arrivent sur un plateau de travail. On peut leur donner une couleur, les espacer et les toucher. La forme revient doucement ; le mot a une présence et un rythme, même sans faire un geste précis.

On l'offre à un voisin ou on l'installe comme petite enseigne. Un mot offert devient un souvenir signé, avec son texte et ses choix d'aspect. Pour le garder lisible dans la ville, son exposition peut utiliser une représentation légère du résultat ; on ne laisse pas chaque caractère simuler indéfiniment à chaque porte.

**Ce qui se passe après.** Berlingot expose notre mot légèrement de travers et lui donne un titre très sérieux. Réglisse choisit un « CHUT » pour son coin calme, puis ajoute qu'il s'adresse seulement au vent. Au retour, ils citent le texte réellement choisi.

**Le plaisir à répéter.** Refaire une enseigne pour une saison, composer un nom de maison ou offrir une autre intention. Aucun score de beauté ni contrôle d'un mot secret ne conditionne l'amitié. Le texte personnel reste une création du joueur ; les réactions ne prétendent pas en comprendre le sens. Les intentions proposées ont, elles, des réactions écrites à la main.

**À éprouver.** Édition et retour au village sans perdre le brouillon, transaction unique pour conserver la création, lecture des accents pris en charge, partage de son aspect et récupération si la destination est rangée. Commencer la mesure avec un mot court comme DOUX ; le budget final de caractères dépendra de la mesure, pas du plafond technique de 128 objets de scène.

Liens : N01, N05, N06 et N13 du plan 017.

### G02 — Le petit concert de gouttes

Trois gouttes posées sur une table ont chacune une couleur, une taille et une voix. On les presse dans l'ordre que l'on veut. Le son glisse, la goutte rebondit et un signe visible indique la note. Une courte séquence de cinq pressions peut devenir la sonnette de sa maison ou l'air d'une fête.

**Ce qui se passe après.** Praline joue trop vite ; Caramel en reprend seulement deux notes et prétend avoir inventé la version pour la sieste. Guimauve reconnaît notre sonnette au prochain passage. Le souvenir porte sur la séquence choisie, pas sur notre précision rythmique.

**Le plaisir à répéter.** Changer l'ordre, comparer deux timbres, écouter un voisin répondre. Chaque goutte reste jouable librement après l'enregistrement. L'action « Écouter » rejoue seulement sur demande, sans ajouter une musique permanente au village.

**À éprouver.** La synthèse actuelle produit des sons de matière, pas une gamme accordée. Concevoir trois hauteurs simples et conserver la signature sonore de souplesse. Au clavier, trois boutons nommés correspondent aux gouttes ; aucun réflexe, maintien simultané ou son audible n'est requis pour enregistrer la séquence. Une rangée de cinq signes en garde la lecture quand le son est coupé.

Liens : N06, N09 et N16. Le cadeau est d'abord la sonnette ou le motif musical, sans bonus de pépites à chaque répétition.

### G03 — Le facteur de la rivière rose

Dragée trouve un petit débarcadère qui permet de confier un billet au courant. On choisit un destinataire et une intention courte. Le message voyage dans une enveloppe en sucre ; on peut le suivre depuis les ponts jusqu'à une corbeille sèche en aval.

**Ce qui se passe après.** Le destinataire écrit une réponse liée au billet. Un voisin croisé sur un pont commente notre étrange métier de facteur. Une première livraison complète devient une anecdote de Dragée ; les suivantes servent à se saluer ou à inviter quelqu'un.

**Le plaisir à répéter.** Observer le trajet sous une autre lumière, choisir un autre correspondant ou prendre une carte postale depuis le pont. Il n'y a ni course contre le courant ni lettre perdue pour toujours.

**À éprouver avant de promettre ce parcours.** La rivière possède un courant et plusieurs biefs, mais pas de circuit postal. Vérifier le trajet réel, les ponts et les arrêts contre une berge. L'état de la lettre doit rester indépendant de l'objet flottant : si l'onglet ferme, l'objet est avalé ou le trajet se bloque, le billet reste récupérable à la corbeille ou à la boîte aux lettres. La version assistée « Confier au courant » produit la même livraison sans exiger de suivre l'objet. Une animation guidée peut être une solution si la dérive libre n'est pas fiable ; la choisir explicitement après l'essai.

Liens : N02, N03 pour Dragée, N13 et N20. Première exploration technique, après les souvenirs et les demandes persistantes du plan 017.

### G04 — Les broches de rencontre

À la conclusion d'une histoire, le voisin propose un petit signe en gelée à porter : une initiale, une goutte d'une couleur choisie ou une forme déjà disponible. On l'approche de son personnage ; elle se colle sur le côté et accompagne ses pas. L'option « Porter » offre la même pose sans manipulation fine.

**Ce qui se passe après.** Le voisin reconnaît sa broche. Deux habitants peuvent commenter la même tenue de façons différentes ; le cadeau rappelle une histoire sans devenir une statistique de puissance. Le joueur peut préférer l'exposer sur son perron.

**Le plaisir à répéter.** Composer une tenue pour une carte postale, changer de souvenir, offrir une initiale en retour. La version de départ propose une broche portée à la fois ; ce choix de lisibilité n'abaisse pas les possibilités actuelles de création de chimères dans l'éditeur.

**À éprouver.** Les greffes existent, mais ajoutent une forme aux contacts. Mesurer la marche, les ponts, les passages étroits et le visage avec la broche. Préserver la propriété du cadeau quand on l'arrache, le range, annule puis recharge. Aucun objet indispensable à une histoire n'utilise la liste de lettres avalées ; cette liste a une capacité et peut remplacer ses anciens éléments.

Liens : N01, N03 et N05. L'amitié et l'histoire restent acquises si la broche n'est plus portée.

### G05 — La signature du confiseur

Après avoir composé un goûter, presser un petit cachet dans son glaçage : feuille, spirale ou fantôme. La gelée s'enfonce puis reprend un peu de volume autour du dessin. On choisit ensuite une finition et on regarde le voisin ouvrir le paquet.

**Ce qui se passe après.** Caramel reconnaît la spirale que nous lui avons déjà offerte ; Berlingot demande si l'empreinte est une « édition limitée ». Le motif peut aussi servir à signer un pot ou une dalle de biscuit, en prolongeant N10.

**Le plaisir à répéter.** Chercher un accord entre parfum, couleur et motif, plutôt qu'obtenir une forme jugée parfaite. Le cachet se choisit aussi dans une liste au clavier et s'applique avec une commande simple.

**À éprouver.** Une pression actuelle n'enregistre pas automatiquement une sculpture. La première version conserverait le choix du cachet, son orientation et sa couleur, puis reconstruirait le motif. La gravure visuelle sur un nouveau modèle reste à réaliser. Une sculpture libre dont chaque creux serait conservé ferait l'objet d'une recherche et d'un format propres.

Liens : N05, N09 et N10. Le premier cachet en forme de feuille vient de l'herbier de praliné. Plus tard, le moule rendu à Réglisse pourrait offrir un autre motif : l'objet de son histoire deviendrait lui aussi un outil créatif utilisable ensuite.

### G06 — La fenêtre aux petits secrets

Dans le salon de thé ou chez soi, placer un souvenir translucide sur une tablette devant la fenêtre. En le tournant, un petit motif intérieur devient plus facile à voir ; avec une lumière chaude ou froide, il prend une autre présence. On peut demander « Regarder » pour obtenir une vue lisible et sa description, sans devoir chercher le bon angle.

**Ce qui se passe après.** Dragée dessine ce qu'elle pense avoir aperçu. Guimauve y voit un nuage, Caramel un biscuit. Le joueur choisit une légende ; l'objet exposé et la légende reviennent dans une conversation.

**Le plaisir à répéter.** Trouver un emplacement qui plaît, associer deux souvenirs dans une vitrine, comparer l'ambiance de jour et de nuit. Le secret est une découverte de mise en scène, pas un objet rare accessible seulement à une heure réelle précise.

**À éprouver.** Les matières translucides et les lettres avalées donnent une piste visuelle, pas un système d'objets souvenirs exposables déjà terminé. Concevoir un seul modèle avec un motif intérieur simple, comparer sa lecture en Éco et en qualité standard, puis décider si l'effet mérite d'être décliné. L'éclairage ne modifie ni la collision, ni la disponibilité de la récompense.

Liens : N07, N12 et N17. À explorer lorsque la maison ou une première vitrine offre un lieu où l'exposer.

## Les lieux acquièrent une habitude

Ces rôles prolongent les commerces actuels ; ils ne supposent pas que leurs intérieurs soient déjà visitables.

| Lieu existant | Rituel proposé | Qui lui donne du caractère ? | Trace après la visite |
| --- | --- | --- | --- |
| Halle | Fabriquer un mot ou choisir un cachet, en plus de l'atelier de meubles | Berlingot conseille la présentation ; Réglisse prête son moule | Une enseigne ou une signature que l'on reconnaît dans la ville |
| Boulangerie | Découvrir une base de goûter et un conseil d'association, tout en conservant la boutique actuelle | Guimauve donne une idée simple, sans imposer l'achat du jour | Une recette annotée dans le carnet |
| Pâtisserie | Présenter un goûter personnel au comptoir, en plus de la vente de trouvailles | Caramel commente notre association plutôt que son prix | Un emballage signé ou une réaction que l'on peut relire |
| Salon de thé | Recevoir un voisin, jouer les gouttes ou exposer un souvenir à la fenêtre | Les goûts et les dialogues des six habitants | Un coin qui change avec les projets et accueille de nouvelles rencontres |
| Ponts et rivière | Suivre un billet et regarder les réponses passer | Dragée, qui se pose toujours une question de plus | Une correspondance ; aucun trajet ne remplace l'accès ordinaire au courrier |
| Tour et place | Donner un petit concert ou choisir une lumière pour la carte postale de fête | Praline lance le rendez-vous ; les autres ont chacun une façon d'y participer | Une mélodie ou une décoration exposée, avec son auteur |

Une activité est disponible en s'approchant de son lieu et en utilisant l'action contextuelle. Les instructions se découvrent au premier essai. Le village garde sa vue dégagée ; les choix de création apparaissent pendant l'activité et se referment à sa fin.

## Une scène écrite : « Un MERCI qui tangue »

Cette scène sert à juger le ton et les conséquences avant d'écrire du code. Les branches sont des choix de jeu proposés, pas le compte rendu d'un parcours exécuté.

**Condition de départ :** le joueur a aidé Réglisse et a un souvenir à remercier. Berlingot se tient près de la halle pendant un créneau où il est déjà dehors.

> **Berlingot** — On peut remercier quelqu'un avec cinq lettres. Évidemment, leur disposition compte énormément.
>
> **Joueur** — Je veux faire un mot pour Réglisse.
>
> **Berlingot** — Dans ce cas, gardons un peu de travers. Il se méfie des grandes cérémonies.

Le plateau propose MERCI. On peut choisir une couleur et un espacement, toucher une lettre, puis garder la création ou recommencer. Une validation simple reste disponible ; aucun étirement n'est imposé.

| Choix du joueur | Réaction proposée | Conséquence persistante |
| --- | --- | --- |
| Offrir le mot à Réglisse | « Cinq lettres, hein. Tu as dû y passer un moment. Je vais les mettre à l'abri du vent. » | Le souvenir enregistre le destinataire et l'intention ; Réglisse expose le mot dans un emplacement sûr prévu pour ce cadeau |
| Garder le mot pour son perron | Berlingot : « Se remercier d'être venu jusqu'ici, c'est un début tout à fait honorable. » | La création est disponible à installer ; aucune réaction future ne suppose qu'elle a été offerte |
| Revenir plus tard | « Les grandes œuvres peuvent attendre le goûter. » | La création préparée est conservée ; aucun ingrédient ni cadeau n'est consommé avant validation |

**Lors d'un retour, si le cadeau est encore exposé :**

> **Réglisse** — Il penche un peu. Je le trouve bien comme ça.

**Si le cadeau n'est plus exposé :**

> **Réglisse** — Ton petit mot ? Je l'ai gardé. Il ne faut pas croire que je laisse tout traîner.

La seconde phrase demande que le cadeau soit réellement conservé dans la progression. Si le joueur a seulement gardé son propre mot, Réglisse ne dit aucune de ces deux phrases. Les états « préparé », « conservé pour soi », « offert » et « exposé » sont distincts.

Une répétition de ce rituel permet de créer et de discuter, mais ne redonne ni une récompense d'histoire unique ni une série de cœurs à chaque dépôt. Le joueur apprend que ses choix changent la réponse, et non qu'il doit répéter une transaction.

## Choisir les essais utiles

| Ordre | Essai | Ce que l'on cherche à apprendre | Ce qui pourrait faire changer l'idée |
| --- | --- | --- | --- |
| 1 | G05, le cachet de feuille obtenu dans l'herbier de praliné, sur un seul goûter | La découverte se prolonge-t-elle par un rituel agréable ? La signature se remarque-t-elle ? | Si l'empreinte n'est visible qu'en gros plan, réserver son usage à l'emballage et aux objets examinables |
| 2 | G03, un billet sur le trajet complet de la rivière | Le trajet donne-t-il envie d'explorer les berges ? Est-il lisible et récupérable ? | Choisir la dérive libre, un parcours guidé ou un simple rituel de dépôt selon le résultat observé |
| 3 | G06, un souvenir saisonnier dans une fenêtre du salon de thé | Le motif se découvre-t-il sous plusieurs lumières et dans les profils requis ? | Si le rendu ajoute du coût sans découverte lisible, conserver un bel objet simple avec sa légende |
| 4 | G02, trois gouttes puis un air de rendez-vous de quartier | A-t-on plaisir à rejouer sans récompense ? La séquence se comprend-elle en silence ? | Si la précision devient le sujet, supprimer tout enregistrement de rythme et garder seulement l'ordre |
| 5 | G01, un mot court puis une légende de souvenir ou un cadeau conservé | Le toucher et la création rendent-ils la découverte plus personnelle ? Le mot reste-t-il reconnaissable ? | Si l'édition ressemble à une corvée, proposer une composition prête à personnaliser ; si l'exposition est illisible, en changer la représentation |
| 6 | G04, une broche portée puis rangée | Le souvenir se reconnaît-il sans gêner visage, marche ou passages ? | Si une greffe gêne le jeu, la broche peut rester un objet exposé ; ne pas masquer une régression de contact |

Les premiers essais accompagnent l'herbier de praliné puis les promenades du plan 017. La correspondance flottante reste une exploration technique distincte : elle ne bloque pas le premier parcours. La persistance des observations et des cadeaux est nécessaire dès le départ ; les histoires longues et la maison viennent ensuite.

Pour chaque futur essai avec code : utiliser Portly, qualifier l'annulation et le retour au document, puis mesurer la ville réelle avec ses habitants et les nouveaux objets. Les représentations légères proposées sont des options à comparer ; aucun gain de performance n'est revendiqué avant mesure.

## Bilan de conception

Le plan 017 couvre l'attachement aux habitants, le foyer, la collection et la vie commune. Ces six activités ajoutent un geste caractéristique à offrir, jouer, écrire, porter, signer et observer. Elles donnent des pistes concrètes pour que les projets du village utilisent les lettres et la matière qui sont déjà au cœur de Jelly Text.

La conception est documentée ; les prototypes, essais utilisateurs, assets et fonctionnalités décrits restent des travaux futurs. Aucune validation automatique ou capture de la version actuelle ne peut tenir lieu de preuve pour ces activités nouvelles.
