# Laboratoire volumétrique expérimental

Le laboratoire utilise réellement des particules MLS-MPM sur le GPU : transferts P2G, forces et collisions de grille, transfert G2P, gradient de déformation et matrice affine APIC. Aucune physique hybride ne tourne dans `MpmLaboratory`. La forme de repos est échantillonnée sur CPU une fois ; le tableau initial est libéré après upload. La simulation n'effectue pas de lecture des particules vers le CPU.

Les transferts quadratiques et le suivi du gradient de déformation suivent la formulation de [Hu et al. et son exemple expliqué](https://github.com/yuanming-hu/taichi_mpm/blob/master/mls-mpm88-explained.cpp). L'utilisation d'accumulateurs entiers est également documentée par [WebGPU-Ocean](https://github.com/matsuoka-601/WebGPU-Ocean). Notre reconstruction est une surface volumique calculée à partir de la densité des particules ; elle diffère du rendu écran de cette référence. Aucune performance de ces projets n'est revendiquée pour Jelly Text.

## API réservée à Codex

```ts
const lab = new MpmLaboratory(); // géométrie vide, aucun tableau de particules ou buffer GPU
await lab.init(renderer, document, { profile: "standard" });
const mesh = new THREE.Mesh(lab.geometry, sharedJellyMaterial);
lab.step(seconds, { objectId: "jelly-1", localPoint: [0, .02, 0], target: [.03, .12, 0] });
const changed = lab.updateSurface(); // false au repos ; true après reconstruction GPU
lab.sampleDiagnostics(performance.now());
await lab.readDiagnostics(); // obtenir explicitement une lecture des petits compteurs
lab.dispose();
```

Le runtime possède le mesh, le matériau, la caméra et les caustiques ; le laboratoire possède sa géométrie et ses buffers. Il doit être le seul moteur actif. L'application valide le document avant de détruire le moteur précédent, puis attend sa destruction complète avant de préparer le suivant. Le pas est choisi **une seule fois à la préparation**, entre 1/480 et 1/960 s, selon le matériau le plus contraignant et un plafond par profil issu de la qualification GPU : **Léger au plus 1/480 ; Standard et Étendu au plus 1/960**. `step` accumule les fractions et ne supprime aucun retard. Le pas reste fixe pendant une simulation et ne change ni les lois, ni la masse, ni les particules. Le runtime borne lui-même les deltas de l'interaction ; la capture hors ligne transmet les durées exactes. `metrics.stepSeconds` indique le pas réellement utilisé, `metrics.nominalCfl` sa vérification nominale, et `metrics.simulationTime` provient du nombre de pas effectivement achevés sur GPU, actualisé à la lecture des diagnostics.

Le calcul utilise le CFL acoustique **nominal autour du repos**, `dt × sqrt((λ + 2μ)/ρ) / h`. Au maximum autorisé (μ=38 Pa, λ=2000 Pa, ρ=1050 kg/m³), le candidat 1/480 donne environ 0,412 en Léger, 0,635 en Standard et 0,858 en Étendu. Le solveur choisit le premier pas qui respecte **à la fois** le plafond du profil et un CFL nominal maximal ≤0,45. Standard Gelée avait un CFL nominal de 0,4271 à 1/480 mais a échoué au contact sur GPU ; ce candidat est donc interdit, y compris lorsque le calcul nominal le permet. Le choix utilise les paramètres de chaque objet et l'éventuel override diagnostic, jamais les réglages des futurs objets. Une modification interne de matière incompatible avec le pas courant est refusée avant mutation et demande un redémarrage ; aucun ajustement en cours de simulation n'est permis. La condition nominale ne garantit pas la stabilité sous de fortes déformations : les résultats matériels priment sur ce calcul.

| Profil | Particules max. | Grille | Sommets max. | Pas |
|---|---:|---:|---:|---:|
| light | 16 000 | 64³ | 180 000 | 1/480 s |
| standard | 32 000 | 96³ | 360 000 | 1/960 s |
| extended | 64 000 | 128³ | 600 000 | 1/960 s |

Le nombre réel dépend du volume et de l'espacement de semis ; il n'est pas gonflé pour remplir le budget. Si le premier échantillonnage dépasse la limite, l'espacement augmente pendant la préparation uniquement. Ces valeurs sont enregistrées dans les métriques. Aucun changement de budget ou de particules n'intervient en cours de simulation.

Les sous-pas d'un appel `step` sont enregistrés dans un seul compute pass : remise à zéro GPU des indices, préparation des transferts, activation des nœuds, gather vers la grille, G2P et validation du compteur restent des dispatchs distincts et ordonnés. Les [frontières de dispatch constituent les portées de synchronisation WebGPU](https://www.w3.org/TR/webgpu/#programming-model-synchronization). Il ne faut pas fusionner ces kernels en supposant une barrière globale à l'intérieur d'un dispatch. Ce regroupement réduit les ouvertures de passe et permet de chronométrer tous les sous-pas avec une paire de timestamps ; il ne diminue pas leur nombre.

Le domaine physique est `[-.21, 0, -.21] → [.21, .42, .21]`, en mètres. Deux couches de nœuds fantômes protègent le stencil de transfert, sans agrandir ce domaine physique. Une scène initiale hors domaine est refusée ; les objets ne sont pas déplacés silencieusement. De un à trois objets sont acceptés. Les identifiants doivent être uniques. Un glyphe trop petit pour recevoir huit particules est refusé. Les contours et ouvertures proviennent du même SDF de repos que l'hybride.

## Matière et interaction

Deux lois sont disponibles :

- **Gelée** : contrainte compressible de type Neo-Hooke `μ(FFᵀ − I) + λ log(det F) I`, avec transport de la matrice affine APIC et du gradient F. La souplesse règle μ entre 8 et 38 Pa ; λ vaut 900 Pa pour résister à la compression même avec un cisaillement souple. L'identité de repos est initiale, sans contrainte qui ramène artificiellement les centres de lettres à leur place.
- **Sirop** : pression volumique monotone `λ log(J) I`, relaxation de la partie déviatorique de F et contrainte visqueuse symétrique. La fonte règle λ de 2000 à 1000 Pa et la viscosité de 0,105 à 0,025 Pa·s. La pression continue de résister lorsque J diminue, au lieu de s'affaiblir à forte compression. Le volume et la masse restent portés par les particules.

Seules les recettes **Gelée** (`jelly`) et **Sirop** (`syrup`) sont acceptées. Bonbon, Slime et Personnalisé sont refusés avant destruction de la scène active : un document personnalisé ne conserve pas assez d'information pour déduire sa loi volumétrique d'origine. L'utilisateur applique d'abord Gelée ou Sirop aux objets concernés. La validation et le choix de loi utilisent les recettes de chaque objet ; la recette par défaut des futurs objets ne remplace pas ces choix. Deux objets peuvent donc utiliser les deux lois dans le même laboratoire.

Le runtime expose actuellement la couleur, le changement explicite de recette avec redémarrage, le profil avec redémarrage, la pause et le reset. Il ne publie aucun slider de matière volumétrique ; les réglages d'adhérence et de préservation de lettres ne sont pas présentés comme équivalents à l'hybride. Une option technique `material: "gel" | "viscous"` impose une loi commune uniquement pour les diagnostics. `updateAppearance(document)` est une API moteur réservée qui valide couleurs et paramètres compatibles avant application ; elle ne constitue pas une autorisation de construire des sliders UI. Tout changement d'identité, de nombre, de placement initial ou de géométrie nécessite une nouvelle préparation.

La prise cible un identifiant et une ancre locale de repos. Elle applique une force sur un voisinage de rayon 28 mm, avec décroissance gaussienne, amortissement et accélération plafonnée à 8 m/s². Les gestes n'injectent pas directement une vitesse illimitée. Le sol a une réponse sans pénétration et une friction latérale ; les côtés et le plafond sont des parois du laboratoire.

## Surface, optique et ressources

Après la simulation, les particules projettent leur volume et leurs couleurs sur 27 nœuds avec les mêmes poids quadratiques. Des accumulateurs entiers séparés portent densité et propriétés optiques. Une passe résout ces valeurs, puis marching cubes génère la surface et un compteur de dessin indirect. Les positions, normales, couleurs et atténuations restent sur GPU. `jellyAtten.w` contient une approximation bornée de trajet dans la densité ; le matériau consomme cet attribut comme un vec4 pour éviter l'alias de normal vec3/vec4 dans Three. La même valeur reste disponible dans `normal.w`.

Le seuil de surface vaut 0,40 de la densité de repos. Le lissage provient du noyau de transfert ; il dépend du profil et peut fermer les petites ouvertures. Il ne s'agit pas d'une surface analytique exacte. Les couleurs sont mélangées selon les contributions de volume en espace linéaire. Les paramètres optiques utilisent les mêmes recettes que l'hybride. Le trajet optique s'arrête à la première sortie et ne résout pas les traversées multiples.

Le transfert particules → grille ne réalise plus 108 additions atomiques par particule et sous-pas. Chaque particule prépare sa contrainte et sa matrice affine, puis rejoint une liste de cellule par un `atomicExchange`. La cellule correspond à la base entière du stencil quadratique, afin de conserver exactement ses 27 destinataires. Les cellules occupées activent leurs nœuds voisins ; un dispatch indirect traite ensuite uniquement les nœuds actifs. Pour chaque nœud, un thread parcourt les listes des 27 bases possibles et somme localement les contributions. Chaque contribution est arrondie en entier **avant** addition, comme dans l'ancien scatter ; l'algorithme ne remplace pas cette règle par un arrondi final d'une somme flottante.

Les arguments indirects sont écrits sur GPU avec un bind group distinct, retiré avant le dispatch indirect : le même buffer ne peut pas servir simultanément de stockage inscriptible et d'arguments indirects. Une cellule est limitée à 1 024 particules ; une saturation ou un lien invalide déclenche le flag 32 et interrompt la simulation, sans perdre une partie des contributions en silence. `metrics.activeCells` et `metrics.activeNodes` sont issus des compteurs GPU. Le reset des indices parcourt encore la grille dense ; son coût reste inclus dans `physics`.

La surface utilise toujours des additions atomiques entières 32 bits. La préparation calcule les échelles d'après la masse/volume total. Chaque contribution de quantité de mouvement est bornée et vérifiée pour que même une concentration extrême tienne dans les sommes entières locales. Les dépassements de budget de surface sont signalés. Chaque taille de buffer est comparée aux limites de l'adaptateur avant allocation. La somme publiée est celle des buffers possédés par l'app, sans prétendre mesurer toute la mémoire GPU.

## Diagnostics et erreurs

Une lecture asynchrone d'environ **240 octets** fournit les drapeaux, pas terminés, nombre de sommets, centroïdes et bornes des trois objets. Elle conserve aussi la première particule fautive, son déterminant, sa vitesse, la norme de sa matrice affine et le pas de détection. `sampleDiagnostics` limite cette lecture à 4 Hz. Les `proxies` servent uniquement à une sélection approximative du laboratoire ; ils ne remplacent ni les positions physiques, ni un picking précis de surface. Le passage près du plafond ou des côtés est signalé séparément ; le contact normal au sol ne constitue pas une alerte de domaine.

`beginTiming(timestampMs, listener)` active une mesure facultative à rattacher au callback d'animation correspondant. Les timestamps couvrent le pass complet de `physics`, puis les passes `field` et `meshing`. La résolution est soumise après `updateSurface`; `flushTimings()` attend les lectures existantes avant de finaliser un benchmark. Sans `timestamp-query`, les valeurs restent absentes. Un échantillon au plus par seconde est produit ; il ne constitue pas un compteur de FPS. Le coût de `clearBuffer` de la densité, exécuté hors pass, n'est pas inclus dans `field`.

Les flags sont persistants jusqu'au reset :

| Bit | Échec |
|---:|---|
| 1 | Déformation, déterminant ou vitesse instable |
| 2 | Contribution de quantité de mouvement hors budget |
| 4 | Stencil d'une particule sorti de la grille |
| 8 | Accumulateur de densité invalide |
| 16 | Budget de sommets dépassé |
| 32 | Liste de cellule invalide ou dépassant 1 024 particules |

Les passes de simulation cessent sur GPU lorsque le flag devient non nul. Le runtime affiche `metrics.error`, met en pause et propose une nouvelle préparation. Aucun basculement caché vers l'hybride, changement de profil ou suppression d'objet n'est réalisé. Les erreurs de compilation/préparation détruisent les ressources avant de remonter. La destruction est idempotente.

## Checkpoints pour la capture

`captureGPU()` retourne un objet opaque avec `dispose()`. Les particules, matrices F/C et compteurs sont copiés vers des buffers GPU, sans lecture CPU. Les paramètres, le document, les petits proxies et l'accumulateur de temps sont conservés avec le checkpoint. Les checkpoints d'une instance partagent un budget maximum de 256 Mio ; ils doivent être libérés dès la fin de l'export.

`restoreGPU(checkpoint)` remet les buffers sur la même file GPU et reconstruit la surface. Le caller met d'abord la simulation en pause et attend `readDiagnostics()` pour éviter le retour tardif d'une ancienne mesure. Le checkpoint est valide uniquement dans le laboratoire qui l'a produit, jusqu'à sa destruction ; il ne permet pas de restaurer une instance déjà détruite après changement de moteur. Les buffers d'attributs et de dessin indirect sont explicitement libérés même lorsque l'initialisation échoue avant le premier rendu Three.

## Qualification

`scripts/verify-lab.ts` vérifie semis reproductible, ouvertures du O, masse/volume, poids MLS (partition de l'unité et premier moment nul), budgets d'entiers et refus des scènes invalides. Un oracle compare aussi le scatter et le gather sur 240 particules et 6 480 contributions : mêmes sommes entières par nœud, indépendamment de l'ordre inversé des listes ; conservation de la masse et de la quantité de mouvement dans le budget d'arrondi par contribution. Ces vérifications CPU ne prouvent pas l'exécution des shaders ou la stabilité GPU.

`verifyLaboratoryGPU(renderer, {profile, material, seconds})` dans `src/lab/verify-gpu.ts` exécute une chute réelle, vérifie que le centroïde GPU descend, que le temps de simulation est exact, que la densité produit des sommets et qu'aucun flag n'apparaît, puis détruit les ressources. Il renvoie un rapport explicite même après échec. Suspendre le moteur interactif avant de l'exécuter. Une qualification visuelle et le benchmark de 30 secondes restent nécessaires pour revendiquer les objectifs de fluidité, particulièrement pour trois caractères et les profils les plus coûteux.

La vérification GPU du 8 septembre 2026 est conservée dans [gpu-contact-fixed.json](../artifacts/implementation-2026-09-08/gpu-contact-fixed.json). Elle porte sur un seul blob de 4 896 particules, profil light, lâché à 0,18 m :

| Loi | Temps simulé | Sommets finaux | Centroïde final, hauteur | Flags |
|---|---:|---:|---:|---:|
| Gel | 0,5 s | 6 924 | 5,45 mm | 0 |
| Visqueux | 0,5 s | 528 | 1,31 mm | 0 |
| Gel | 1 s | 4 644 | 9,63 mm | 0 |

Les trois passages finissent avec des ressources applicatives libérées et sans erreur signalée. Ces résultats vérifient le passage du premier contact au sol après correction ; leur durée est un temps simulé et ne mesure pas le débit d'images. L'étalement très prononcé appelle encore une calibration visuelle des recettes. Ce rapport ne qualifie ni la tenue des lettres, ni la stabilité à long terme, ni trois caractères en profil Standard, ni l'objectif de 30 fps.

Après regroupement des passes et remplacement du transfert atomique, [gpu-gather.json](../artifacts/implementation-2026-09-08/gpu-gather.json) confirme l'exécution réelle des nouveaux shaders et la réussite des mêmes trois scènes :

| Loi | Temps simulé | Sommets finaux | Centroïde final, hauteur | Flags |
|---|---:|---:|---:|---:|
| Gel | 0,5 s | 6 912 | 5,46 mm | 0 |
| Visqueux | 0,5 s | 528 | 1,31 mm | 0 |
| Gel | 1 s | 4 620 | 9,31 mm | 0 |

Les trois passages libèrent leurs ressources. Les résultats restent proches de la référence, sans identité bit à bit : préparer et stocker les transferts change les chemins de calcul flottant. L'oracle entier démontre l'équivalence de la somme pour les mêmes contributions déjà préparées ; il ne démontre pas l'identité de toute une simulation GPU. La qualification de performance Standard est distincte de ces tests courts.

Les mesures directes du gather à l'ancien pas de 1/960 montrent que la physique reste le coût principal. [Standard](../artifacts/implementation-2026-09-08/lab-standard-gather-direct.json) : 27 223 particules, 7 frames actives, médiane 133,6 ms et p95 249,7 ms ; deux mesures GPU de physique, médiane 241,14 ms. [Léger](../artifacts/implementation-2026-09-08/lab-light-gather-direct.json) : 7 905 particules, 385 frames actives, médiane 66,8 ms et p95 116,7 ms ; physique GPU médiane 55,84 ms sur 27 échantillons. Les périodes en pause sont exclues de ces distributions. Ces résultats ne satisfont pas l'objectif de 30 fps ; ils motivent le pas 1/480 réservé au Léger. Ils ne mesurent pas encore les performances de ce nouveau pas.

[gpu-light-480.json](../artifacts/implementation-2026-09-08/gpu-light-480.json) valide ensuite les trois smokes réels avec Léger à 1/480 : gel 0,5 s (6 672 sommets, hauteur du centroïde 6,62 mm), visqueux 0,5 s (480 sommets, 1,24 mm), gel 1 s (5 136 sommets, 10,41 mm). Aucun flag n'est signalé et les ressources sont libérées. Cela valide ces blobs courts ; la qualification de trois glyphes en Léger reste distincte.

**Candidat Standard Gelée à 1/480 rejeté.** [lab-standard-480.json](../artifacts/implementation-2026-09-08/lab-standard-480.json) rapporte une instabilité après 19 frames et 0,2875 s simulée, malgré un CFL nominal de 0,42709 : particule 10 972, déterminant 0,178383, vitesse 0,094733 m/s, norme affine 184,799, détection au pas138. Le seuil de déterminant 0,18 reste inchangé. Standard est revenu à 1/960 dans le sélecteur, avec un test empêchant sa réactivation sur la seule foi du CFL nominal. Aucun objectif de fluidité n'est revendiqué pour ce profil.

## Recette interactive Léger à 1/480 s

Sur GEL (7 905 particules, grille 64³), 3 681 frames couvrent 81,283 s simulées : médiane 17,2 ms, p95 48 ms, maximum 98,2 ms. Les 81 requêtes GPU physique donnent une médiane de 4,784 ms et p95 9,437 ms. Aucun flag. Un grab réel suivi du relâchement conserve un état fini après 184,652 s simulées. Les lettres se déforment fortement dans ce gel peu rigide ; la conservation de leur silhouette n’est pas celle du moteur hybride.

Preuves : `artifacts/implementation-2026-09-08/lab-light-480.json` et `lab-light-grab.json`. Le poste est partagé et ce relevé interactif ne valide pas le protocole A/B ni le p95 demandé de 40 ms. Il n’est pas extrapolé au profil Standard.
