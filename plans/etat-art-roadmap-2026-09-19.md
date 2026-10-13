# Jelly Text — état de l’art, bilan et roadmap

19 septembre 2026 · Base Git `573d358` + modifications locales présentes lors de l’audit.

## Décision proposée

**Conserver l’hybride comme moteur du produit, améliorer d’abord sa régularité et sa surface, puis lui donner des contacts et des déformations réellement locaux.** Garder le laboratoire MPM pour comparer les matières qui coulent ou fusionnent.

Le gain attendu vient de quatre propriétés cohérentes : une silhouette ronde, une matière dont la profondeur se lit, une réaction au bon endroit quand on la touche, et un visage qui accompagne cette réaction. Ajouter des oscillations ou des particules ne suffit pas à les obtenir.

L’app dispose déjà de XPBD, d’un pas fixe, d’une surface implicite GPU, d’une mascotte expressive, de bulles, de caustiques, de recettes et d’une qualité adaptative. La roadmap existante déclare les lots mascotte 0–5 livrés. Ce rapport traite de leur prochain niveau de qualité.

## Périmètre et niveau de preuve

- Lecture du code actuel, des contrats, de la roadmap et des comptes rendus de qualification. Aucun fichier applicatif modifié, aucun build ou test relancé.
- Serveur existant `Jelly Text/dev`, port 5273, retrouvé via Portly et réutilisé. Observation dans le navigateur intégré de l’accueil et de « Un visage · Studio bleu ».
- Consultation des dépôts et publications primaires ci-dessous ; observation des démos publiques Softie et Jelly Baby. Les autres références ont été étudiées par leurs sources et documents, sans benchmark local.
- Les observations visuelles portent sur ces cadrages. Les risques déduits du code ne sont pas présentés comme des bugs reproduits ou des lenteurs mesurées.
- Les durées de lots et seuils de qualité sont des **estimations et objectifs proposés**, pas des résultats acquis. Ce panorama est une sélection technique adaptée au produit, pas un classement exhaustif du marché.

## 1. Références à étudier

### Applications et expériences proches

| Référence | Statut / licence constatée | Apport pour Jelly Text | Limite de transposition |
| --- | --- | --- | --- |
| [Softie WebGPU](https://github.com/yuanyang749/softie-webgpu) · [démo](https://softie.520ai.site/) | MIT, prototype WebGPU/Three.js | Meilleure référence proche pour la rondeur, les grands reflets, les inclusions et la cohérence visage/corps. Le dépôt décrit des ressorts modaux à 120 Hz et un champ de déformation commun au corps et au visage. | Un personnage peut être très convaincant avec une physique réduite. Cela ne résout pas les collisions et fusions de nombreux glyphes. Plusieurs principes sont déjà adaptés dans Jelly Text. |
| [Jelly Baby](https://github.com/scottstts/Jelly-Baby) · [démo](https://jelly.scottsun.io/) | GPL-3.0-only | Référence de scène : gel profond, bois, lumière de fenêtre, ombres et actions de promenade. Le projet propose déplacement, saut, étirement/lancer et commandes tactiles. | Univers de jeu plus large. Prendre la direction visuelle comme référence ; toute reprise de code doit respecter la licence. Le dépôt Jelly Text indique actuellement ne pas incorporer ce code. |
| [Glass](https://github.com/hjunhuh/glass) · [démo](https://glass.fleet.im/) | MIT | Référence produit pour saisir un texte, choisir un effet 3D et exporter une image. Utile pour des presets visuellement finis et un résultat rapidement partageable. | Son README laisse animation/vidéo dans la roadmap ; ne pas le présenter comme moteur de corps mous. |
| [3D Typing Effects — Codrops](https://tympanus.net/codrops/2022/11/08/3d-typing-effects-with-three-js/) | Tutoriel et code public ; licence de chaque dépôt à vérifier avant reprise | Texte échantillonné, objets répétés, instanciation ; idées pour apparition, bulles typographiques ou variantes graphiques. | Effet de composition de particules, pas simulation d’un volume élastique continu. |

**Lecture visuelle de cette session.** Softie donne beaucoup de place à son personnage et rend ses rondeurs et ses petites inclusions immédiatement lisibles. Jelly Baby fait lire l’épaisseur par la réfraction du décor et l’absorption colorée ; son bois présente un grain fin. Dans les deux vues locales examinées, Jelly Text est plus pâle, montre des angles sur les contours et laisse peu percevoir les bulles. Ce constat justifie un travail de surface, d’échelle et d’éclairage ; il ne prouve pas à lui seul quelle passe graphique en est responsable.

### Simulation et déformation

| Référence | Licence / nature | Ce qu’il faut étudier | Choix proposé |
| --- | --- | --- | --- |
| [Ten Minute Physics — Soft Bodies](https://matthias-research.github.io/pages/tenMinutePhysics/index.html) · [code de la démo](https://github.com/matthias-research/pages/blob/master/tenMinutePhysics/10-softBodies.html) | Permission de type MIT dans l’en-tête de ce fichier | Maillage tétraédrique, masses nodales, contraintes de volume et prise locale. Exemple compact qui aide à comprendre le lien entre le volume simulé et la peau. | Première base pédagogique pour un prototype local, sans importer toute l’app. |
| [Holtsetio / softbodies](https://github.com/holtsetio/softbodies) · [démo](https://holtsetio.com/lab/softbodies/) | MIT pour le code ; crédits distincts pour les assets | Corps mous et collisions dans Three.js WebGPURenderer ; adaptation de TetSim en TSL. | Référence d’architecture particulièrement proche de la stack. À comparer sur un objet avant portage. |
| [XPBD-FEM](https://github.com/jak-xyz/xpbd-fem) · [démo](https://jak-xyz.github.io/xpbd-fem/) | Code public ; licence de réutilisation non identifiée dans les éléments consultés | FEM incompressible à petits pas XPBD, énergies néo-hookéenne et Yeoh. | Référence scientifique et expérimentale ; ne pas classer comme dépendance librement réutilisable sans licence établie. |
| [WebGPU-Ocean](https://github.com/matsuoka-601/WebGPU-Ocean) et [Splash](https://github.com/matsuoka-601/Splash) | MIT | MLS-MPM, transferts GPU et rendu de fluide en espace écran. Splash utilise un Narrow-Range Filter pour améliorer la surface. | Utiles au laboratoire et au Sirop. Le rendu écran d’un liquide ne garantit pas les ouvertures fines de O/B/8. |
| [EA SEED / PB-MPM](https://github.com/electronicarts/pbmpm) · [démo](https://electronicarts.github.io/pbmpm/) | BSD-3-Clause, implémentation WebGPU liée à SIGGRAPH 2024 | Alternative de MPM fondée sur les positions ; branche de publication plus lisible que la branche optimisée. | Meilleure piste de comparaison avancée pour le laboratoire. Le README prévient que sa démo n’est pas bien adaptée au mobile. |

Les grands nombres de particules affichés par certaines démos ne sont pas des objectifs transposables : lois matérielles, stabilité, maillage, optique, appareil et scénario diffèrent. Splash documente notamment un compromis entre sous-pas et incompressibilité ; l’adopter aveuglément pourrait rendre la gelée plus compressible.

Trois lectures structurantes : [XPBD, 2016](https://matthias-research.github.io/pages/publications/XPBD.pdf) pour la compliance et les contraintes ; [Small Steps, 2019](https://matthias-research.github.io/pages/publications/smallsteps.pdf) pour comparer sous-pas et itérations ; [Stable Neo-Hookean sous contraintes, 2021](https://matthias-research.github.io/pages/publications/neohookean.pdf) pour séparer réponse volumique et déformation de forme. **XPBD est une méthode de résolution : l’employer sur huit coins ne donne pas automatiquement une matière volumétrique détaillée.**

### Mascottes et personnages

| Référence | Statut | Idée transférable |
| --- | --- | --- |
| [Inochi2D](https://inochi2d.com/) · [moteur](https://github.com/Inochi2D/inochi2d) | Moteur BSD-2-Clause ; marionnettes 2D par maillages et paramètres | Séparer comportement, paramètres expressifs et déformation. Composer regard, paupières et bouche sans multiplier les animations concurrentes. Référence pour le visage, pas pour la matière 3D. |
| [three-vrm](https://github.com/pixiv/three-vrm) | MIT, intégration VRM dans Three.js ; exemples WebGPU | Bibliothèque à considérer si le produit accueille un jour des avatars importés. Les modèles gardent leurs propres licences. Peu de bénéfice immédiat pour notre goutte procédurale. |
| [Shijima-Qt](https://github.com/pixelomer/Shijima-Qt) | GPL-3.0, **abandonné et archivé selon le README actuel** | Référence de compagnon qui vit dans son environnement et possède des comportements autonomes. Son statut de maintenance exclut d’en faire une nouvelle base technique. |
| [Mate Engine](https://github.com/shinyflvre/Mate-Engine) | Source publique, licence annoncée mixte AGPLv3/MateProv2 ; personnage par défaut avec droits distincts | Personnalisation et interaction de compagnon 3D. À traiter comme comparaison fonctionnelle, pas comme bloc open source permissif prêt à intégrer. |

Le bon ajout pour Jelly Text serait une petite personnalité déterministe : curiosité, anticipation, récupération, fatigue légère, réactions à un autre objet. Le contrôleur existant fournit déjà huit situations ; l’enjeu est leur intensité et leur enchaînement. Un agent conversationnel ou un avatar humain n’est pas nécessaire à cette qualité.

### Matériaux et textures

- [Three.js MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) documente transmission, absorption et épaisseur, avec un coût supplémentaire par pixel. Jelly Text utilise déjà cette famille via NodeMaterial : il faut calibrer la chaîne existante.
- [Drei MeshTransmissionMaterial](https://drei.docs.pmnd.rs/shaders/mesh-transmission-material) expose des compromis utiles entre échantillons, résolution des buffers et faces arrière. C’est une référence d’optique et de budgets ; sa transposition vers notre pipeline WebGPU/TSL demande une étude, pas un remplacement direct du matériau.
- [Material Maker](https://github.com/RodZill4/material-maker), [MIT](https://github.com/RodZill4/material-maker/blob/master/LICENSE.md), permet de produire des textures procédurales et de peindre des modèles. Bon outil de préparation pour des variations de rugosité et normales cohérentes.
- [Poly Haven](https://polyhaven.com/license) fournit textures et HDRI sous CC0. Utiliser un petit ensemble de cartes PBR de bois, avec échelle physique connue et versions réduites, serait plus utile que charger de nombreuses textures très lourdes.

## 2. Bilan du dépôt

### Acquis solides

TypeScript sans framework UI, Three.js r185/WebGPU ; moteur hybride à 1/240 s ; cage XPBD avec distances et volumes ; SDF commun et briques stables ; sommeil ; transactions de gestes et historique ; relecture/export ; contrôleur facial par mascotte ; bulles instanciées ; environnement PMREM ; adaptation de pixels et caustiques avec hystérésis. Le laboratoire réalise déjà du MLS-MPM/APIC et possède ses diagnostics GPU.

Les références Softie et les principes déjà adaptés sont consignés dans [THIRD_PARTY.md](/Volumes/Dev/Code/Jelly-text/THIRD_PARTY.md). Les anciens projets locaux Blobby Jr et Mascot-evolution y sont mentionnés ; ils n’ont pas fait l’objet d’un nouvel audit ici.

### Constats vérifiés et priorités

P1 : à traiter au prochain cycle ; P2 : amélioration structurelle ou de finition. Une limite assumée n’est pas assimilée à une régression.

| Priorité | Constat et preuve | Conséquence / action proposée |
| --- | --- | --- |
| P1 | Le chemin actif accumule tous les pas dans [hybrid.ts:54](/Volumes/Dev/Code/Jelly-text/src/engines/hybrid.ts:54). `FixedStepper` possède un plafond mais n’a aucun appel dans `src`. La pause automatique intervient au-delà de 500 ms, sauf démarrage, dans [runtime.ts:600](/Volumes/Dev/Code/Jelly-text/src/runtime.ts:600). | Une frame à 400 ms peut demander ~96 pas hybrides au retour. Risque de rattrapage qui entretient la lenteur, non mesuré ici. Séparer budgets interactifs et temps exact d’export. |
| P1 | [localAnchor:50](/Volumes/Dev/Code/Jelly-text/src/sdf/topology.ts:50) retire le yaw ; [integrateGrab:392](/Volumes/Dev/Code/Jelly-text/src/physics/world.ts:392) utilise ensuite ces coordonnées sans rotation inverse correspondante vers le monde. | Incohérence statique à reproduire : la prise peut se décaler après rotation en Explorer. Unifier point de prise, cible, vecteur de déplacement et cage. |
| P1 | Les impacts déplacent le centre et excitent un squash global ; [world.ts:380](/Volumes/Dev/Code/Jelly-text/src/physics/world.ts:380) ne transmet à la cage que la prise. [resolveContact:608](/Volumes/Dev/Code/Jelly-text/src/physics/world.ts:608) répond suivant l’axe centre-centre. | Limite de l’hybride : le matériau ne s’écrase pas localement contre l’obstacle. Faire agir les contraintes de contact sur la déformation et employer la normale locale. |
| P1 | Rayon de sphère `BLOB_RADIUS*.078`, puis nouvelle multiplication par `BLOB_RADIUS` dans l’échelle d’instance : [bubbles.ts:45](/Volumes/Dev/Code/Jelly-text/src/graphics/bubbles.ts:45), [bubbles.ts:85](/Volumes/Dev/Code/Jelly-text/src/graphics/bubbles.ts:85). | Diamètre calculé au repos ≈0,128 mm. La taille ne suit pas `geometry.size`, contrairement au centre. Corriger la convention d’unité et qualifier la lisibilité avant d’augmenter le nombre de bulles. |
| P1 | Cellule de surface fixe de 5,4 mm pour des lettres de 84 mm : [constants.ts:36](/Volumes/Dev/Code/Jelly-text/src/constants.ts:36), [bricks.ts:48](/Volumes/Dev/Code/Jelly-text/src/sdf/bricks.ts:48). La qualité adaptative change les pixels et caustiques, pas cette cellule. | Environ 15,6 cellules sur une hauteur nominale ; augmenter le DPR ne lisse pas la silhouette. Comparer un maillage plus fin sur une scène bornée avant d’implémenter un niveau de détail local. |
| P2 | [mascot.ts:122](/Volumes/Dev/Code/Jelly-text/src/graphics/mascot.ts:122) reprojette les sommets du visage et recalcule les normales ; appelé à chaque rendu, même avec `dt=0`. | Coût CPU et allocations à profiler avec huit visages. Éviter les mises à jour quand pose/cage sont identiques, puis envisager une déformation GPU si le profil le justifie. |
| P2 | [cage.ts:18](/Volumes/Dev/Code/Jelly-text/src/physics/cage.ts:18) : huit coins, interpolation trilinéaire ; volume de l’enveloppe, déplacements bornés à 55 % des demi-axes. | Limite documentée : déformations fines et volume des traits non représentés. Comparer une cage enrichie et des tétraèdres qui suivent réellement la forme. |
| P2 | [gpu-mesher.ts:168](/Volumes/Dev/Code/Jelly-text/src/sdf/gpu-mesher.ts:168) estime l’épaisseur le long de la normale en dix pas, bornée entre 8 et 60 mm ; [jelly-material.ts:39](/Volumes/Dev/Code/Jelly-text/src/graphics/jelly-material.ts:39) ajoute une correction angulaire. | Stabilisation volontaire, mais épaisseur approximative. Tester tailles et traits fins sous le même éclairage ; améliorer le trajet optique sans supprimer les garde-fous sans remplacement. |
| P2 | [caustics.ts:79](/Volumes/Dev/Code/Jelly-text/src/graphics/caustics.ts:79) recadre la projection avec les bornes ; pas d’historique temporel ; grille de projection fixe 255×255 segments. | Risque de variations temporelles et de coût peu rentable en Haute qualité. Stabiliser le cadrage et mesurer le bénéfice avant plus de résolution ou une accumulation temporelle. |
| P2 | [table.ts:15](/Volumes/Dev/Code/Jelly-text/src/graphics/table.ts:15) : bois principalement dans la couleur, rugosité uniforme ; gel sans microstructure locale. | Ajouter un relief discret et une rugosité corrélée au grain, avec filtrage. Pour la gelée, variation très légère attachée à la matière. |
| P2 | [expression.ts:218](/Volumes/Dev/Code/Jelly-text/src/graphics/expression.ts:218) force le repos en mouvement réduit ; les bulles sont également retirées. | Choix actuel explicite, pas défaut de conformité déclaré. Évolution proposée : garder les expressions informatives statiques et retirer seulement l’animation autonome. |

### Ce que les mesures permettent réellement d’affirmer

Le [compte rendu mascotte](/Volumes/Dev/Code/Jelly-text/docs/verification/interface-mascot.md) rapporte pour une recette du 16 septembre médiane 16,7 ms et p95 17,6 ms sur la machine utilisée. Cela ne qualifie pas tous les scénarios et appareils.

Le [laboratoire](/Volumes/Dev/Code/Jelly-text/docs/laboratory.md:118) rapporte sur GEL/Léger médiane 17,2 ms, p95 48 ms, sans flag, sur un poste partagé. Ce n’est pas une validation du protocole A/B. Standard à 1/480 a été rejeté pour instabilité ; aucun objectif de fluidité n’est revendiqué pour ce profil. Ces résultats historiques n’ont pas été reproduits dans cet audit.

Restent documentés : recette complète de Malaxer, mobile à 30 i/s, export ZIP à 30 i/s en live, qualification HTTPS dans le navigateur, recette WebGPU de G12. G13 est indiqué comme prochain lot dans la roadmap, alors que des fichiers de sauvegarde existent déjà dans les modifications locales : **réconcilier leur statut avant de planifier une nouvelle implémentation**.

## 3. Idées concrètes par axe

### Fluidité

Instrumenter le nombre de sous-pas, le retard accumulé et les allocations par frame. Donner un budget à la simulation interactive ; l’enregistrement suit le temps réellement simulé, et l’export conserve sa progression exacte. Conserver le même pas et les mêmes paramètres matériels pendant une simulation.

Réutiliser les tableaux du solveur si le profil confirme le coût GC. Mettre en cache les visages et bulles quand leurs entrées sont inchangées. Adapter aussi la résolution de transmission et le détail visuel selon les coûts mesurés, sans changer silencieusement le modèle physique. Une interpolation d’affichage entre états fixes reste une expérimentation secondaire : avec un pas à 240 Hz, son bénéfice doit être montré à 90/120/144 Hz avant de l’ajouter.

### Déformations et modèle physique

Commencer par la **localisation de la réponse** : pression qui creuse sous le pointeur, base qui s’aplatit au contact, pointe qui continue son mouvement après l’impact. Faire porter ces réactions par des contraintes, puis conserver seulement un léger accent artistique global.

Comparer trois représentations sur une mascotte, O et S : cage actuelle ; cage 3×3×3 ou 4×4×4 ; volume tétraédrique adapté au contour. Ces tailles sont des candidats d’expérience, pas des paramètres de production décidés. Une cage plus dense qui englobe le vide conserve encore le mauvais volume : pour les lettres creuses, la connexion des éléments doit suivre les traits.

Séparer rigidité de cisaillement, résistance à la compression, amortissement, adhérence et plasticité éventuelle. Unifier leurs unités et calibrer avec compression/relâchement, torsion et chute. Mesurer le volume occupé par le glyphe ou le volume tétraédrique, pas seulement celui de la boîte extérieure. Les contraintes d’identité typographique demeurent un contrôle artistique distinct.

Pour les contacts : normales locales, plusieurs points utiles, friction tangentielle, propagation dans la cage ; balayage continu ciblé pour les mouvements rapides et petits obstacles. Le laboratoire MPM reste pertinent pour écoulement, fusion et rupture topologique, mais exige une politique d’identité et d’ancrage du visage avant d’accueillir des mascottes.

### Surface, lumière et textures

Ordre conseillé : **silhouette → normales → épaisseur/absorption → éclairage/contact au sol → microdétails**.

Comparer la cellule actuelle à une surface plus fine sur la mascotte seule ; doubler la résolution sur chaque axe peut multiplier fortement le travail et les buffers. Pour un futur détail local, prévoir raccords de briques, hystérésis et stabilité des ouvertures. Ne pas coupler directement les détails géométriques au framerate sans contrôler les changements de silhouette.

Créer une scène neutre de calibration avec des objets d’épaisseurs différentes et un motif derrière eux. Obtenir un bord mince plus clair, un centre plus absorbant et un visage lisible sous trois lumières. Une approximation de diffusion interne pourra ensuite ajouter un peu de douceur, avec un budget explicite. Ni bruit animé ni forte dispersion chromatique par défaut.

Pour le bois : cartes couleur, normales et rugosité cohérentes, veinage à une échelle mesurée, mipmaps et filtrage au déplacement. Pour le gel : micro-variation faible en coordonnées de repos, afin qu’elle suive l’étirement au lieu de glisser sur l’objet. La fusion impose de traiter les raccords de ces coordonnées ; c’est une dépendance de conception, pas un simple ajout de texture monde.

Pour les bulles : distribution déterministe de tailles, peu d’inclusions mais lisibles, taille liée à l’objet et mouvement suivant sa déformation. Distinguer la lisibilité de la bulle de l’exactitude optique d’une cavité d’air : une sphère transparente imbriquée reste une approximation de rendu.

### Mascotte et qualité d’usage

Faire varier continûment l’effort et la surprise avec l’étirement et l’intensité d’impact. Ajouter une anticipation courte avant un saut demandé, un regard dirigé vers le contact, puis une récupération ; la commande elle-même reste immédiate. Donner aux mascottes des phases individuelles déterministes, sans réveiller en permanence la physique au repos.

Trois opportunités produit : un geste « presser » immédiatement compréhensible ; un preset de prise de vue qui cadre la matière en grand ; une comparaison avant/après au cadrage verrouillé. Réutiliser les services existants pour sauvegarde, comparaison et export. Des contrôles tactiles Explorer peuvent suivre la qualification physique, en préservant le rôle du pointeur d’édition.

## 4. Roadmap ordonnée

Les charges ci-dessous sont des jours de développement concentré pour une personne familière du dépôt, recette comprise. Elles seront réestimées après R0 ; les prototypes ne garantissent pas un moteur livrable dans leur durée.

| Lot | Priorité / charge | Résultat attendu | Dépendance et critère de sortie |
| --- | --- | --- | --- |
| **R0 — Baseline et statut réel** | P1 · 1–2 j | Réconcilier G12/G13 et les restes ; enregistrer scènes, captures, environnement, mesures CPU/GPU et limites. | Commencer ici. Répéter les mêmes scènes trois fois après chauffe ; distinguer compilations, pause et activité. |
| **R1 — Régularité et prise** | P1 · 3–5 j | Budget interactif explicite, temps de replay/export exact, prise correcte après yaw ; profil visage/allocations. | R0. Hitches 100/250/400 ms sans rattrapage incontrôlé ; prise cohérente à 0/90/180/270° ; annulation et undo intacts. [Plan 001](/Volumes/Dev/Code/Jelly-text/plans/001-regularite-gestes.md). |
| **R2 — Matière lisible** | P1 · 4–6 j | Bulles à l’échelle juste ; silhouette/normal mieux résolues ; calibration optique ; bois avec relief et rugosité. | R0 ; budget final après R1. Comparaison contrôlée face/3⁄4/profil, traits fins, caméra lente ; aucune régression des trous ou du budget. [Plan 002](/Volumes/Dev/Code/Jelly-text/plans/002-matiere-surface.md). |
| **R3 — Contacts crédibles** | P1 · 4–7 j | Contact sur la surface et déformation localisée, friction stable, collisions d’obstacles conformes au volume visible. | R1. Compression contre bloc, atterrissage sur rampe et OO : pas de traversée, réponse du côté touché, reprise sans saut. |
| **R4 — Physique plus riche** | P2 · prototype 5–8 j | A/B cage enrichie / tétraèdres XPBD à loi matérielle mieux définie. | R3. Décision poursuivre/abandonner sur volume réel, localité, silhouette, coût et stabilité. Migration/relecture à chiffrer seulement après ce jalon. |
| **R5 — Expressivité et économie au repos** | P2 · 2–4 j | Réactions graduées, réduction des animations informative, mises à jour évitées quand inutiles. | Après R1, possible à côté de R2/R3. Huit mascottes lisibles, pause stable, poses contextuelles en mode réduit et relecture identique. [Plan 003](/Volumes/Dev/Code/Jelly-text/plans/003-mascotte-expressive.md). |
| **R6 — Laboratoire avancé** | P2 · prototype 5–10 j | Comparaison MLS-MPM actuel / PB-MPM sur gel et sirop ; validation stabilité/performance. | R0, critères de R4. Rester expérimental tant que stabilité longue, lettres et budget mobile ne sont pas démontrés. |

**Premier jalon recommandé : R0 + R1 + R2, soit environ 8–13 jours.** Il vise un progrès visible et sensible sans migration générale du moteur. R3 apporte ensuite le principal progrès de toucher. R4 et R6 sont des décisions de recherche ; leurs charges ne doivent pas être additionnées comme une promesse de livraison d’une refonte complète.

## 5. Protocole d’acceptation

| Dimension | Scénarios | Objectif proposé |
| --- | --- | --- |
| Régularité | 1 mascotte, 8 mascottes, JELLY, 10 lettres ; repos puis manipulation | Desktop de référence : p95 ≤18 ms, moins de 1 % des frames >33,3 ms après chauffe. Publier aussi p99 et durée totale. |
| Mobile | Même recette bornée sur un téléphone/tablette WebGPU nommé | Mode 30 i/s : p95 ≤35 ms après au moins 5 minutes. Documenter chauffe, résolution, navigateur et profil, pas seulement le modèle du téléphone. |
| Réactivité | Pointeur → première frame contenant la déformation | Cible instrumentée événement→soumission p95 ≤33 ms sur desktop ; contrôle visuel sur appareil pour la latence réellement affichée. |
| Physique | 30 lancers, compression, torsion, OO/B8, rampe, saisie tournée | Aucune valeur non finie ni inversion ; contact sans traversée dans l’enveloppe de vitesses testée ; mouvement cohérent à 30/60/120 Hz. |
| Volume | Fusion désactivée, compression puis relâchement | Cible initiale ≤5 % de variation du volume matériel sur les cas modérés. Mesurer séparément le volume de cage et celui de la forme. |
| Surface | Caméra lente, objet translaté sous la grille, trois angles et trois lumières | Aucun trou fermé involontairement, pas de rupture de reflet/brique ; distinguer défaut géométrique et défaut de normale. |
| Ressources | 100 ajouts/suppressions/undo ; pause et reprise | Plateau des ressources après chauffe ; pas de croissance continue. Les octets de buffers applicatifs ne sont pas la mémoire GPU totale. |
| Relecture / sortie | Prise, rotation, marche, saut, PNG et animation courte | Identité des événements et temps simulé conservée ; sauvegarde/rechargement cohérents ; résultat exporté comparé à la relecture. |

Pour les mesures, garder les scènes et trajectoires existantes de [app-scenarios.ts](/Volumes/Dev/Code/Jelly-text/src/services/app-scenarios.ts), fixer résolution/qualité/lumière et conserver les rapports JSON. Mesurer les tâches CPU, les vrais timestamps GPU quand disponibles, les frames et leur couverture séparément. Pour chaque choix coûteux, exiger une comparaison A/B sur la même machine.

## 6. Arbitrages

- Garder la mascotte en goutte unique, le bleu et le bois déjà décidés ; améliorer leur exécution.
- Traiter les collisions et la résolution avant d’augmenter le nombre de bulles ou la brillance.
- Conserver Three.js/WebGPU ; aucune migration React/R3F n’est nécessaire pour utiliser les idées des références.
- Ne pas remplacer l’hybride par MPM sur la seule foi d’une démo fluide. Le laboratoire existe et ses difficultés sont documentées.
- Évaluer la physique sur le toucher, le volume et la lisibilité ; un solveur plus complexe peut produire un moins bon résultat artistique ou coûter trop cher.
- Avant toute reprise, conserver la licence et les crédits du fichier précis ; distinguer code, modèles et textures. Public sur GitHub n’implique pas licence permissive.

Les trois plans joints sont des propositions d’exécution pour les premières priorités. Leur statut est TODO ; aucune amélioration décrite ici n’est annoncée comme implémentée.
