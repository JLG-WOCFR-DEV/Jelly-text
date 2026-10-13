# Passation à Grok — personnage, performances et qualification

**25 septembre 2026 · VALIDÉE PAR LE PROPRIÉTAIRE · lancement et transmission à Grok autorisés.**

Ce document est le prompt complet de passation. Le propriétaire a validé le plan et demandé explicitement de démarrer Grok et de lui transmettre le travail. Réaliser les lots ci-dessous dans l’ordre, sans redemander confirmation pour les opérations locales et réversibles prévues. Une indisponibilité matérielle laisse le lot concerné ouvert ; continuer les autres lots possibles.

## 1. Mission et résultat attendu

Tu reprends Jelly Text après les améliorations de la mascotte inspirées de Softie. Le personnage existe et fonctionne. Tu dois consolider ce résultat, optimiser ce qui est mesuré et terminer la qualification disponible. Ne repars pas d’une démo neuve et ne réimplémente pas les lots déjà livrés.

Le propriétaire demande un matériau de gel convaincant, des inclusions internes, des transitions douces lors de la fermeture des yeux. **Le visage comporte uniquement yeux/pupilles, bouche et sourcils. Aucune joue, pommette, rougeur, nez, accessoire ou nouveau trait.** La « texture » désigne ici profondeur optique et matière ; ne rajoute pas automatiquement du bruit ou du grain.

Livrable final : correctif facial seulement si son gain est prouvé, scènes de qualification réutilisables, rapport avec preuves, tableau PASS/FAIL/NON VÉRIFIÉ et liste exacte des travaux restants. Aucun déploiement, commit ou push.

## 2. Point de reprise et protection du travail existant

- Dépôt : `/Volumes/Dev/Code/Jelly-text`.
- Branche observée : `codex/grok-g10-a11y`.
- HEAD observé : `573d35825faa7437326d601eda87198c43485ce6`.
- **HEAD n’est pas la version livrée.** Une grande partie du travail existe dans les modifications locales et les fichiers non suivis.
- Serveur observé : Portly `Jelly Text/dev`, port 5273. Vérifier son état courant ; ne pas supposer qu’il tourne encore.
- Three : `0.185.1`, épinglé. L’adaptateur GPU et les tests de cycle de vie sont qualifiés pour cette version.
- Les captures et mesures sont dans `artifacts/audit-2026-09-25/`, ignoré par Git. Ne pas les supprimer sous prétexte qu’ils sont ignorés.

Avant toute écriture : `git status --short`, branche, HEAD, puis lire le manifeste `docs/grok/etat-personnage-2026-09-25.json`. Comparer l’état courant aux empreintes des fichiers de référence. Une différence ultérieure n’autorise aucun rétablissement automatique : lire la nouvelle version et signaler les écarts qui invalident le plan.

Interdits : reset/clean/stash automatique, checkout de fichiers depuis HEAD, restauration d’une ancienne session avec son code, nouvelle branche/worktree à partir de HEAD seul, suppression des changements préexistants, formatage global. Travailler dans ce checkout. Capturer les diffs du début ; distinguer ensuite ton delta du travail antérieur. Ne pas ajouter tous les fichiers à l’index.

Un seul Grok, pas de sous-agents ni de processus agent en parallèle. Ne pas présumer qu’un autre lot travaille sur les mêmes fichiers : vérifier avant d’éditer. Si un fichier change pendant ton intervention, réconcilier avec son contenu courant, pas avec une copie obsolète.

## 3. Documents à lire et ordre de confiance

Lire dans cet ordre :

1. `AGENTS.md` pour Portly et les contraintes du dépôt.
2. Cette passation intégralement.
3. `plans/004-personnage-softie-ia-effort.md`, surtout le reste à faire consolidé.
4. `docs/verification/personnages-mouvement-2026-09-25.md` et `qualite-personnage-2026-09-25.md`.
5. `docs/verification/subdivision-fusion-2026-09-25.md`.
6. Les sections utiles de `personnage-softie-2026-09-25.md`, `docs/contracts.md` et `THIRD_PARTY.md`.
7. Le code des seuls modules du lot en cours.

Les anciens plans 001/002/003 et relais G12–G16 contiennent des baselines et instructions historiques. Ne pas interpréter leurs extraits comme des défauts encore présents. Ne pas lancer un ancien relais G16 : le composant `src/ui/animation-panel.ts` et son test existent déjà. Le présent relais porte sur le personnage, pas sur une refonte d’interface.

En cas de contradiction : instruction actuelle du propriétaire, puis cette passation validée, puis état réel du code et preuves datées. Ne jamais transformer une phrase historique « fait » en preuve d’une recette qui n’a pas eu lieu.

## 4. Frontières d’intervention explicites

Les règles générales de `docs/grok/README.md` réservaient le rendu à Codex pour les anciens lots UI. **L’acceptation du présent relais autorise une exception limitée à H1**, pas une ouverture générale du moteur.

| Zone | Autorisation dans cette passation |
| --- | --- |
| `src/graphics/mascot.ts` | Modification ciblée H1 : cache/invalidation et coût de mise à jour ; API exportée et résultat visuel préservés |
| `scripts/verify-mascot.ts`, `verify-expression.ts` | Régressions utiles de H1 ; préserver les assertions préexistantes |
| `scripts/review-crowd.{html,ts}`, `review-mascot.{html,ts}`, `review-fusion.{html,ts}`, `inspect-surface.ts` | Instrumentation et scénarios de développement, jamais importés depuis l’entrée de production |
| Nouveaux `scripts/review-handoff-*` ou `scripts/verify-handoff-*` | Seulement si les fixtures existantes ne couvrent pas le cas ; pas de deuxième moteur |
| `docs/verification/grok-personnage-2026-09-25.md`, `docs/grok/*personnage*`, section d’avancement du plan 004 | Rapport, preuves, état des lots et passation retour |
| `package.json` | Ajouter un script de vérification nécessaire uniquement ; pas de dépendance ni mise à niveau |
| `src/graphics/expression.ts`, `mascot-surface.ts`, `bubbles.ts`, `jelly-material.ts`, `caustics.ts`, environnement et lumière | Lecture pour comprendre et vérifier ; pas de modification de production dans ce relais |
| `src/sdf/**`, `src/physics/**`, `src/lab/**`, `src/engines/**`, `src/runtime.ts`, `src/input.ts`, `src/app/**`, constantes et save codec | Lecture et reproduction uniquement ; défaut découvert → cas minimal + diagnostic + correctif proposé pour Codex |
| UI, styles, bibliothèque, export, configurations globales | Pas de refonte ni de changement de production ; vérifier via l’interface existante |

Si H1 exige de déplacer une responsabilité vers une zone non autorisée, conserver une reproduction et proposer le changement ; ne pas contourner cette frontière par une API privée, un monkey patch runtime ou un accès DOM détourné. Continuer les lots de qualification indépendants. La revue visuelle H4 produit des propositions, elle n’autorise pas à recalibrer tous les matériaux.

## 5. Ce qui fonctionne déjà — ne pas dégrader

### 5.1 Surface et optique

- Profil de goutte partagé par CPU, GPU, picking et ancrage du visage : `src/sdf/mascot-profile.ts`.
- Mascotte isolée : peau paramétrique 64 × 48, 3 185 sommets et 18 048 sommets de triangles. Raccord de normales aux pôles et à la couture.
- Cache de peau livré dans `mascot-surface.ts` : forme/cage séparée de translation, yaw, squash et optique. Comparaison des valeurs de cage, car la physique les mute en place.
- Sommets de peau en coordonnées monde ; matrice du mesh identité. **Ne pas déplacer le squash vers `mesh.scale` sans traiter le modèle de transmission Three : l’épaisseur serait multipliée une seconde fois.**
- Couleurs, absorption et diamètre optique communs entre peau et union : `mascot-optics.ts`, `jelly-material.ts`, packing GPU.
- Une mascotte proche d’un autre corps ou d’un pont rejoint l’union implicite. Un pont entre deux tiers peut aussi la croiser et imposer cette union.
- Fusion : grille 5,4 mm, intersections affinées, normales évaluées sur le champ près des mascottes, subdivision uniforme ×4 si le pool le permet.
- Limites : 384 briques, 1 179 648 sommets de pool, 77 670 448 octets applicatifs pour le pool commun. Repli uniforme ×1 si ×4 ne tient pas ; ne pas supprimer `refinementLimited` ou masquer `overflow`.
- Une scène dépassant la capacité de base n’est pas un rendu complet réussi. Ne pas augmenter globalement les plafonds ou diviser la cellule par deux pour faire passer une recette.
- À la sortie de fusion, les anciens dessins indirects doivent être vidés. Des métriques de sommets retardées pendant le mouvement ne prouvent pas à elles seules un résidu visible ; figer et inspecter les vrais buffers dans la fixture.

### 5.2 Visage, temps et bulles

- Un `FaceController` par identité d’objet, pose déterministe issue de l’horloge de simulation. Pas de minuterie aléatoire autonome.
- Clignement : fermeture 75 ms, maintien 40 ms, ouverture 155 ms ; composé après le lissage de la pose de base pour obtenir une fermeture complète. Ne pas réintroduire un double lissage.
- Pupilles masquées selon l’ouverture ; bouche fermée et bouche réellement ouverte ; sourcils liés au corps.
- Priorités existantes à conserver : impact, prise, décollage, joie, curiosité/marche/repos selon le code ; ne pas changer leur ordre pour gagner du CPU.
- `FaceController.step` a des règles de `dt=0`, pause et recul de temps. Les lire avant de cacher son résultat. La pause ne doit pas faire progresser le visage ; un corps déplacé ou une restauration peuvent quand même nécessiter une reprojection géométrique.
- `pointerLook` dépend aussi de la caméra et du pointeur. Une scène physiquement immobile n’implique pas un visage immuable en lecture.
- Mouvement réduit : pas de clignement/animation autonome, expressions informatives conservées. Les bulles statiques restent présentes.
- Bulles : 32 par personnage pour 1–3, 16 à partir de 4, 12 à partir de 8 ; en Éco 12/8/6. Un nuage instancié, capacité 256. Approximation de contours d’air réfractés, pas vraie optique multi-interface.
- Auto : baisse progressive puis remontée après cinq fenêtres stables de trois secondes, médiane <17,5 ms et p95 <18,5 ms. Auto remonte vers Équilibré/512 px, jamais automatiquement vers Élevé/1024. Ne pas toucher à ces seuils pour masquer une régression.

### 5.3 Mesures de référence, pas promesses universelles

Recette `review-crowd.html`, 960 × 540 logiques, DPR 1 ou 2, Apple Metal 3 local, Élevé/caustiques 1024, huit corps actifs :

| Cas | Cadence médiane / p95 | CPU total médian | CPU visage médian |
| --- | --- | --- | --- |
| Avant cache de peau, DPR 1 | 16,7 / 16,8 ms | 8,6 ms | 1,6 ms |
| Après cache, DPR 1 | 16,7 / 17,1 ms | 5,0 ms | 1,7 ms |
| Après cache, DPR 2 | 16,7 / 17,1 ms | 5,0 ms | 1,7 ms |
| Quatre paires, DPR 1 | 16,7 / 17,1 ms | 3,5 ms | 1,8 ms |

Les peaux passent de 5,3 à 1,4 ms CPU médian ; les paires utilisent le GPU et leur CPU de soumission n’est pas comparable. Un intervalle de 33,3 ms est conservé dans la recette des paires. DPR 2 = charge locale 1920 × 1080, pas test mobile. Les premières données `crowd-metrics.json` utilisent à tort le suffixe `*Ms` dans `activeBodies` : il s’agit de nombres de corps ; la fixture actuelle a corrigé les noms.

## 6. Ordre de travail et autonomie

Ordre : **H0 → H1 → H2 → H3 → H4 → H5**. Si un mobile est déjà accessible sans nouvelle configuration, faire sa baseline H5 tôt puis reprendre l’ordre. Ne pas attendre un appareil absent pour avancer localement.

Raisonner soigneusement sur invalidation, lifecycle et horloges. Un seul lot modifié à la fois ; ne pas mélanger optimisation et changement artistique. Les modèles suggérés dans le plan 004 sont historiques : utiliser le Grok configuré, sans annoncer un modèle ou effort que le CLI n’a pas confirmé.

### H0 — Établir une baseline fiable avant tout correctif

1. Inventorier branche, changements locaux, versions et fichiers utiles ; consigner les écarts au manifeste.
2. `portly status`. Réutiliser le serveur sain. S’il ne l’est plus, suivre `AGENTS.md`, pas de `npm run dev &`.
3. Vérifier les recettes précédentes et lancer les tests ciblés mascotte/expression/bulles via Portly.
4. Ouvrir `http://127.0.0.1:5273/scripts/review-crowd.html`, choisir huit, Élevé, DPR 1, Rebonds continus. Une mesure = trois secondes de chauffe + quinze mesurées.
5. Vérifier statut terminé, huit corps actifs, environ 900 intervalles à 60 Hz, aucune erreur. Conserver le JSON réel, puis un passage au repos.
6. Identifier navigateur, adaptateur, dimensions physiques/logiques, DPR réel, qualité, caustiques, compte de bulles, état de mouvement réduit. Fermer/mettre au repos les autres scènes WebGPU créées pour les tests.

**Sortie H0 :** rapport de baseline et reproduction du coût facial. Si le coût n’est plus significatif sur la machine courante, ne pas inventer une optimisation ; expliquer et poursuivre la qualification.

### H1 — Réduire le travail facial, avec une invalidation correcte

**Fichiers principaux :** `src/graphics/mascot.ts`, tests mascotte/expression, fixture de charge. Lire `Face`, `Part`, `MascotFaces.update`, `pointerLook`, `applyPose`, `FaceController.step`, `mascotSurfacePoint` et `mascotBodyPoint`.

**Mesure avant décision :** distinguer état/pose, projection des sommets et normales. Le marqueur `faces` de la fixture regroupe tout ; une instrumentation temporaire plus fine est permise dans la fixture ou le fichier autorisé, mais pas des logs par sommet en production. Conserver une baseline exportable et retirer les sondes inutiles à la fin.

**Première voie à tester, pas solution imposée :** conserver le calcul des entrées et du contrôleur, puis éviter seulement la réécriture de géométrie quand pose finale et transformation de corps pertinentes sont identiques. Ne pas sauter `step` simplement parce que le corps est endormi : le clignement, l’inactivité et le regard peuvent évoluer.

Éléments à intégrer ou à démontrer inutiles dans la clé d’invalidation :

- identité du visage, création/suppression et visibilité (`slurp < .98`) ;
- tous les champs de `FacePose` utilisés par la pièce : ouverture, pupille, regard, sourire, bouche, sway et sourcils ;
- position, yaw, squash, taille, scale, slurp du corps ;
- présence/dimensions de cage et ses 24 déplacements, **par valeur**, pas seulement sa référence ;
- effet caméra/pointeur via la pose calculée ;
- retour dans le temps, reset, relecture, undo/redo, retrait/réapparition du corps, passage de moteur.

Le numéro de frame, une référence d’objet ou la seule vitesse ne sont pas une clé suffisante. Ne pas arrondir arbitrairement la pose pour gagner du temps : cela peut produire des marches visibles. Une pièce invisible doit se rafraîchir correctement quand elle redevient visible. Les caches doivent être bornés par les objets vivants et disparaître dans `remove`/`dispose`.

Si les normales dominent, tester une solution dont la correction est démontrable. Ne pas supprimer globalement `computeVertexNormals()` sous prétexte que le visage est sombre : le matériau d’encre est éclairé. Ne pas déplacer tout le visage sur une transformation rigide alors que les traits sont projetés sur une cage non affine. Ne pas transposer aveuglément le cache de peau : l’expression modifie elle-même la géométrie avant projection.

**Tests à écrire avant le correctif :**

| Cas | Résultat attendu |
| --- | --- |
| 30 mises à jour strictement identiques après initialisation | Aucun upload/recalcul inutile ; visage visible inchangé |
| Corps au repos mais temps avançant | Clignement complet et inactivité continuent |
| Pointeur bougeant près du visage, puis caméra changée | Regard conforme à la référence au prochain rendu autorisé |
| Pose figée, corps translaté/tourné/compressé | Traits suivent immédiatement le corps |
| Cage modifiée en place | Projection recalculée, pas de visage flottant |
| Pupille cachée puis visible | Pas de géométrie ancienne à la réapparition |
| Réduction de mouvement | Pas d’animation autonome ; prise/impact restent informatifs |
| Pause, reprise, rewind, undo/redo | Sémantique existante préservée, aucune accumulation temporelle |
| Deux puis huit identités, ajout/retrait répétés | Aucun partage de pose entre personnages ni croissance non bornée du cache |

Compléter par une comparaison différentielle des positions/normales avec le chemin actuel sur plusieurs phases et tailles. Prendre des tolérances explicitement liées aux float32, pas un seuil augmenté jusqu’à rendre le test vert. Garder les tests de fermeture complète, cadence 30/60/120, interruption et attachement existants.

**Performance après :** même recette H0, mêmes paramètres, comparer au repos et en rebond. Faire trois passages avant/après si le gain est proche du bruit ; ne pas présenter une différence de 0,1 ms isolée comme une amélioration assurée. Mesurer aussi le coût total et les allocations ajoutées. Un gain uniquement au repos doit être décrit comme tel. En cas d’absence de gain ou de régression visuelle, retirer uniquement ton candidat, conserver les preuves, poursuivre H2.

**Fin H1 :** résultat visuel équivalent, gain mesuré ou décision motivée de ne pas modifier, tests pertinents verts, aucune modification optique/physique.

### H2 — Grandes scènes mixtes et frontières de capacité

Étendre les fixtures existantes, pas le code de maillage. Utiliser de vrais `SceneDocument`/EngineHost et, pour les contacts physiques, le solveur de production. Les trajectoires synthétiques du champ restent acceptables pour inspecter une couture, mais doivent être nommées comme telles.

Matrice minimale, progression du simple vers le coûteux :

1. Mascotte + B, puis O et 8 : proximité sans contact, contact, séparation ; une ouverture de lettre ne doit pas disparaître.
2. Deux couleurs, tailles 0,5 / 1 / 2 : mouvement lent, compression et passage peau → union → peau.
3. Quatre paires puis huit mascottes avec quelques lettres dans la limite d’objets annoncée : mesurer corps, briques, sommets, bulles et mémoire.
4. Pont appartenant à deux tiers qui traverse une mascotte : maintien dans l’union, puis retour propre à la peau quand le pont s’éloigne.
5. Augmenter progressivement la charge jusqu’à proximité du plafond, puis un cas volontairement trop grand. Aucune boucle infinie ou allocation non bornée pour trouver la limite.

Pour chaque cas : configuration reproductible, capture avant/pendant/après, cadence après chauffe, coût CPU et mesures GPU matérielles lorsqu’elles sont disponibles. Les nombres exacts de sommets pendant un mouvement rapide peuvent être retardés : figer la fixture et utiliser `inspect-surface.ts` pour une preuve précise.

Utiliser les inspections existantes : plages indirectes non chevauchantes et bornées, sommets/normales finis, normales unitaires, absence de bords ouverts sur les cas fermés déjà qualifiés, résidu nul du dessin commun après séparation complète. Les jonctions sont soudées à 1 µm dans l’inspecteur ; ne pas simplifier la soudure à une seule clé d’arrondi qui réintroduit de faux bords ouverts.

Différencier repli de subdivision (`refinementLimited`) et dépassement réel (`overflow`/erreur). Décrire l’UI et la possibilité de récupération après une erreur ; ne pas annoncer la dernière image valide comme un nouveau rendu réussi.

**Défaut moteur trouvé :** sauvegarder le document/la trajectoire minimale, attendu/observé, console et buffers utiles. Ne pas réécrire le WGSL, augmenter les plafonds, supprimer le garde-fou ou créer une superposition de deux peaux. Proposer un correctif pour une reprise Codex et continuer les autres vérifications.

### H3 — Endurance, restauration et export

Faire un scénario borné et journalisé, pas un nombre de clics annoncé sans preuve. Préserver les compositions personnelles : utiliser des scènes témoins et des copies dédiées, aucune purge de bibliothèque.

1. Baseline après chauffe : ressources du renderer, buffers applicatifs, nombre de corps/visages/bulles, configuration.
2. Au moins 20 cycles de chargement mascotte → huit mascottes → JELLY/mixte → mascotte, en revenant à la même scène témoin pour les relevés comparables.
3. 50 gestes répartis entre lettre et mascotte : déplacement, malaxage, relâchement, rebond ; inclure une série après Explorer. Consigner réussites, refus et transactions orphelines.
4. Pause/reprise, Annuler/Rétablir, fermeture d’un panneau, perte/reprise de focus et changement d’onglet. Les commandes retrouvent leur disponibilité ; un geste produit une seule entrée d’historique.
5. Enregistrer une courte séquence avec locomotion ou prise, saut/rebond et expression ; relire puis revenir à la scène interactive. Vérifier état restauré et absence de touche maintenue artificiellement.
6. Exporter un PNG et une courte séquence ZIP à 30 i/s via l’UI existante. Inspecter dimensions, images non vides, nombre attendu selon la règle effective d’inclusion des bornes, manifeste et intégrité de l’archive. Le ZIP n’est pas du MP4.
7. Mesurer sur 5 minutes minimum si l’environnement le permet, sans confondre caches de chauffe et fuite. Rapporter la série des ressources aux retours sur la même scène, pas uniquement un maximum.

Éviter les fausses conclusions : `renderer.info.memory` n’est pas toute la mémoire GPU ; la mémoire des buffers applicatifs n’inclut pas tous les tableaux CPU ; un double du device dans un test n’est pas une mesure sur matériel. S’il manque les outils de mémoire, marquer la partie correspondante non vérifiée.

Un test d’export déjà vert ne prouve pas qu’un nouveau fichier a été téléchargé. Conserver et ouvrir le véritable fichier produit. L’annulation d’un export trop rapide peut rester difficile à reproduire : ne pas inventer une observation.

### H4 — Revue artistique finale face à Softie

Référence : `https://softie.520ai.site/`, captures existantes dans les artefacts. Consulter le site actuel seulement si disponible ; préciser la date et l’état observé. Une capture fixe ne donne pas une durée de clignement. Ne pas modifier les préférences d’un service tiers pour cette revue.

Créer une planche de comparaison à taille apparente et angle comparables : face, trois-quarts, profil ; gel sur fond neutre puis sol bois ; yeux ouverts/mi-clos/fermés ; compression et relâchement. Les images de Softie servent au matériau et aux transitions, pas à recopier accessoires, proportions physiques ou toute son interface.

Évaluer séparément : contour, douceur des grands reflets, absorption au centre/bords, visibilité et profondeur des bulles, lisibilité des trois traits, absence de grain scintillant, fermeture sans pupille débordante, continuité effort → impact → joie. Regarder à vitesse normale avant de juger au ralenti.

Sortie : écarts observables priorisés, captures annotées, proposition minimale et critère de réussite pour chaque ajustement encore justifié. **Pas de modification des shaders, de lumière ou de densité dans ce relais.** Une image séduisante ne prouve pas la réfraction ; utiliser la grille de la fixture pour vérifier le comportement optique.

Licences : lire les attributions existantes ; ne copier aucun code/asset externe dans cette phase. Softie est une référence déjà attribuée dans le dépôt ; Jelly Baby demeure une référence séparée, sans incorporation de code GPL. Ne pas prendre les valeurs d’épaisseur ou d’impulsion d’un projet dont l’échelle est différente.

### H5 — Mobile réel, si disponible

Commencer par inventorier l’appareil réellement accessible : modèle, OS, navigateur/version, prise en charge WebGPU, résolution et DPR. Ne pas confondre responsive viewport, émulation tactile, DPR 2 desktop et mobile physique.

Réutiliser un accès HTTPS de confiance déjà autorisé. Ne pas contourner un avertissement de certificat, exposer un serveur au réseau, installer un certificat ou publier une preview à l’extérieur pour terminer ce lot sans instruction du propriétaire. Si l’accès manque, inscrire précisément le besoin et poursuivre les autres lots.

Tester 1/4/8 personnages avec profils Auto puis Éco ; Élevé si les budgets le permettent. Cible de qualification mobile : 30 i/s au minimum sur l’appareil identifié, avec p95 et durée de mesure publiés, sans garantie pour tous les mobiles. Tester cinq minutes pour la chauffe, puis reprise après mise en arrière-plan.

Gestes : sélection, déplacer, malaxer, relâcher, panneau sans déclenchement du canvas, annulation de pointeur si l’environnement permet la reproduction. Vérifier mouvement réduit et orientations portrait/paysage. Ne pas annoncer une promenade tactile si seules les commandes clavier existent.

**Sans appareil :** H5 = NON VÉRIFIÉ — appareil requis. Fournir un protocole manuel immédiatement exécutable et les champs à renseigner. Ne pas changer le statut de tout le projet en bloqué et ne pas déclarer le mobile qualifié à partir des mesures desktop.

## 7. Commandes, outils et règles de mesure

Toutes les commandes de tests/builds et toute tâche bornée de vérification passent par Portly. Exemple à adapter seulement au nom de tâche :

```sh
portly status
job_id="$(portly temp 'node --experimental-strip-types scripts/verify-mascot.ts && node --experimental-strip-types scripts/verify-expression.ts && node --experimental-strip-types scripts/verify-bubbles.ts' --name grok-personnage-cible --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
portly wait "$job_id"
```

Après le correctif retenu et les tests ciblés verts :

```sh
job_id="$(portly temp 'npm run check' --name grok-personnage-final --path /Volumes/Dev/Code/Jelly-text --timeout 30m)"
portly wait "$job_id"
```

Ne pas remplacer par `npx tsx`, installer un runner ou mettre à jour Three/Vite. Une vérification finale complète suffit tant qu’aucun nouveau changement ou échec ne justifie une répétition. Conserver le code de sortie, le job et les erreurs réelles. Les anciens jobs Portly peuvent expirer : les logs déjà sauvegardés sont historiques, pas une exécution du jour.

Pour le navigateur, utiliser les outils réellement disponibles à la session Grok et respecter leurs permissions. Un test DOM sur `createMockApp` ne remplace pas une recette WebGPU ; ne pas déclarer un clic exécuté sans retour d’état ni un visuel vérifié sans capture. Si les outils manquent, livrer ce qui est reproductible localement et nommer précisément la recette manquante.

Ne pas mesurer le coût GPU avec `performance.now()` autour de `renderer.render()`. Les timestamps matériels existants peuvent être absents ; écrire `null`/indisponible, jamais zéro inventé. Attendre la fin d’une lecture asynchrone avant d’attribuer l’échantillon ; ne pas réutiliser une valeur GPU ancienne comme durée de la frame courante.

## 8. Critères de refus d’un correctif

Ne pas retenir un changement qui :

- diminue le nombre de segments, la densité de bulles, la qualité ou la cadence des expressions pour maquiller le gain ;
- réintroduit des joues ou ajoute un trait non demandé ;
- fige le regard ou les paupières, mélange les identités, désynchronise replay/export ;
- détache les traits après yaw, squash ou mutation de cage ;
- altère les ouvertures B/O/8 ou masque une limite de capacité ;
- crée une croissance de cache proportionnelle au nombre de frames ou aux anciennes identités ;
- change le modèle physique, les plafonds GPU, les contrats de sauvegarde ou une dépendance ;
- réduit les tests ou élargit leurs tolérances sans justification physique/numérique ;
- revendique un gain global à partir du seul CPU de soumission ou une qualification mobile à partir de DPR 2.

## 9. Livrables et passation retour

Créer `docs/verification/grok-personnage-2026-09-25.md` avec :

1. État de reprise réel : branche/HEAD, écarts au manifeste, fichiers déjà modifiés avant ton travail.
2. Tableau H0–H5 : FAIT / PARTIEL / NON VÉRIFIÉ, preuves et raison exacte.
3. Pour chaque correctif : reproduction avant, cause démontrée, décision, fichiers et limites.
4. Tests : commandes, jobs, sorties, échecs initiaux corrigés et vérifications finales.
5. Mesures avant/après avec unités, environnement, réglages, chauffe, durée, nombre d’échantillons, qualité et allocations.
6. Captures/exports liés à des fichiers réels sous `artifacts/grok-personnage-2026-09-25/`, noms distincts par scène/profil/DPR et passage.
7. Défauts hors périmètre sous forme de tickets reproductibles pour Codex, sans correctif clandestin.
8. Liste courte « reste à faire », classée par risque utilisateur et dépendance matérielle.

Mettre à jour uniquement l’avancement correspondant dans le plan 004. Ne pas remplacer les recettes historiques ; ajouter un complément daté. Ne pas marquer un lot entier terminé si une partie de sa recette reste absente.

Terminer la session après le rapport. Aucun commit, push, PR, déploiement, installation de dépendance ou lancement d’un autre agent. Le propriétaire valide le résultat livré ; Codex pourra relire les changements avant tout élargissement du périmètre moteur.
