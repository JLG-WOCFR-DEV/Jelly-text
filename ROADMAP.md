# Jelly Text — vers une mascotte proche de Softie

Mise à jour : 15 septembre 2026. Brief de transmission à Cursor / Grok. Ordre proposé : fiabilité → silhouette, sol et lumière → rebonds → exploration au clavier → expressions → finition. Les lots ci-dessous sont à réaliser, sauf les éléments explicitement marqués faits.

## Direction retenue

Une mascotte **bleue**, douce et lisible : un seul volume en goutte, une base large légèrement aplatie et une petite pointe souple. Aucune séparation en deux lobes. Elle peut être soulevée, relâchée et rebondir ; son visage réagit au geste et au contact avec le sol. La scène reste un éditeur de texte et d’objets en gelée.

Le **sol par défaut doit être en bois**, avec un veinage crédible, une finition douce et une échelle cohérente avec les objets. Ajouter un mode explicite **Explorer** pour piloter la mascotte au clavier **AZERTY**, marcher et sauter au milieu des lettres en gelée et des obstacles du décor. L’édition de la composition et la promenade doivent rester deux modes clairement identifiables.

Référence : [démo Softie](https://softie.520ai.site/) et [code Softie WebGPU](https://github.com/yuanyang749/softie-webgpu). La cible est sa qualité de silhouette, ses reflets de studio, sa translucidité et la cohérence entre physique et expressions. Le changement ne consiste pas seulement à poser des yeux sur notre sphère actuelle.

## État vérifié

- **Fait :** bleu Myrtille par défaut pour les nouvelles scènes, lettres, gouttes et mascottes. Les scènes sauvegardées conservent leur couleur explicite. Aperçus du menu Ajouter assortis au bleu.
- **Existant :** barre supérieure, ajout explicite, outils Déplacer et Malaxer, historique, visage attaché à la cage, clignements simples, environnement de studio précalculé.
- **Fait, lot 0 :** l’admission d’un geste est liée à la génération du pointeur. Un second clic sur le même objet n’ouvre plus de transaction orpheline. Les curseurs matière/lumière, le rebond et Explorer attendent `whenIdle` et réessayent au lieu d’afficher « Attendre la fin de la commande ou transaction précédente ». Le garde-fou synchrone de `beginTransaction` reste en place.
- **Vérifié navigateur (lot 0) :** 50 déplacements souris, 12 en pause, 12 tactiles et 8 après ouverture des réglages : aucun message busy, aucune transaction orpheline, Annuler disponible. Les tests CPU couvrent caméra en attente, commit en cours, panneau, relâchement avant admission, interpolation d’une commande entre `whenIdle` et `begin`, et remplacement de clic. Escape, flou, changement d’outil : tests CPU.
- **Fait, lot 1 :** profil goutte partagé CPU/GPU/collisions/visage (`MASCOT_DROP` + `taperMin`) ; bois par défaut des nouvelles scènes, veinage plus large et moins orangé ; hemi/sol neutres ; lumière clé froide + contour ; preset `soft` libellé Studio bleu ; scène témoin `Mascotte · Studio bleu` (une myrtille, qualité haute, sol bois, au repos sur le sol).
- **Vérifié navigateur (lot 1) :** accueil JELLY + goutte sphérique (pas une mascotte) sur bois clair ; démonstration Un visage : une goutte unique, visage lisible, bleu non jauni, ombre de contact, Studio bleu / sol Bois. Raycast CPU sur la nouvelle forme. Pas de publication : lots 3–5 restent ouverts.
- **Fait, lot 2 :** Malaxer relance la simu ; `endGrab` allonge au décollage ; `cancelGrab` ne lance pas ; `bounce` enregistré/rejoué ; événements `grab`/`release`/`impact`/`settled` sur le canevas ; unpause après rebond ignore le hitch 500 ms.
- **Vérifié navigateur (lot 2) :** scène Un visage ; Faire rebondir (pic y 0,097, visage lift puis impact, `bodyEvent` impact/settled, Annuler : Faire rebondir) ; Espace hors champ crée la même entrée d’historique ; Espace dans Ajouter → Texte n’ajoute pas de rebond ; clic Malaxer sélectionne la goutte. Le drag Malaxer complet n’a pas été recetté (le pointeur agent décale les clics canevas). Tests CPU du lot 2 verts.
- **Fait, lot 3 :** un `FaceController` par mascotte ; planche à 8 situations (Repos, Curieux, Marche, Effort, Décollage, Impact, Joie, Sommeil) ; joie après impact hors prise ; regard de marche en espace local (yaw) ; un pas clavier marque `walking` dès le premier cadre ; `dt` 0 à la pause ; bouches bornées sur la SDF.
- **Vérifié navigateur (lot 3) :** Studio → planche, 8 visages identifiables ; Un visage, Faire rebondir : `curious` → `lift` → `impact` → `joy` ; pause hitch fige le visage. Le visage `walk` en Explorer a été vu se déplacer ; le dataset `walk` après le marqueur clavier n’a pas été re-échantillonné (rechargement WebGPU). Deux mascottes : tests CPU. Pas de publication.

## Lot 0 — rendre les gestes fiables · priorité bloquante

**Travail.** Reproduire le refus avec `PlayInput` + la vraie façade `JellyApp` + un adaptateur dont les commandes peuvent être retardées de façon contrôlée. Tracer uniquement l’admission, la fin du geste et les commandes caméra. Tester les trois hypothèses : commande caméra en attente ; transaction précédente mal terminée ; conflit avec une commande de panneau. Conserver le scénario qui échoue comme test avant de modifier le comportement.

Clarifier un propriétaire par geste : repos → candidat au clic → admission du geste → déplacement → fin/annulation. Une commande encore en cours ne doit ni perdre silencieusement le geste ni laisser une transaction ouverte. Si l’admission doit attendre, conserver le pointeur et annuler proprement si celui-ci est relâché avant l’admission. Ne pas contourner la protection de transaction ni retirer les garde-fous globalement.

Séparer le déplacement d’édition de la simulation : position précise en mode Déplacer, sans lancer accidentel, avec restauration de l’état pause/lecture initial. Une commande caméra ne doit pas parasiter un geste sur un objet. Effacer un ancien message d’erreur lorsque le prochain geste réussit.

**Livrable.** Correctif ciblé dans `src/input.ts`, `src/runtime.ts` et, si nécessaire, l’admission des transactions dans `src/app/controller.ts`. Test d’intégration du véritable ordre des événements, pas seulement du callback de déplacement.

**Acceptation.** 50 gestes consécutifs sur lettre et mascotte, en lecture et en pause ; déplacement immédiatement après sélection, cadrage, fermeture des réglages et undo/redo ; annulation par Échap, perte de capture, changement d’onglet et changement d’outil. Après chaque séquence : aucune transaction orpheline, commandes à nouveau disponibles, un undo par geste, caméra immobile pendant le déplacement. Souris et pointeur tactile. Aucun verdict « corrigé » avant disparition du scénario rouge.

## Lot 1 — silhouette et rendu de référence · fait

**Travail.** Remplacer la sphère de mascotte par une goutte unique à base aplatie et sommet doux. Donner à cette forme un profil explicite partagé par le champ CPU, le champ GPU, les collisions et l’ancrage du visage. Ne pas déformer uniquement le mesh visible : clics et physique doivent suivre la même silhouette. Préserver cette identité lors de la duplication et du chargement ; éviter la fusion automatique de la mascotte avec les lettres, sauf action explicite future.

Préparer une scène témoin : une seule mascotte bleue, cadrée en grand, sur un **sol en bois clair, chaleureux et peu brillant**. Faire du bois le défaut des nouvelles scènes et de la scène d’accueil ; conserver le sol choisi dans les scènes sauvegardées. Améliorer le rendu bois existant si nécessaire : veinage discret, proportions crédibles, absence de répétition trop visible ou de scintillement. Garder les autres sols sélectionnables, dont un sol neutre pour comparer la matière.

Ajuster ensemble deux grands reflets de studio, une lumière de contour discrète, une ombre de contact douce et l’absorption du bleu. Éviter que le bois et l’éclairage jaunissent le personnage ou produisent un voile gris-beige. Conserver ensuite ce rendu dans une composition de plusieurs objets.

**Livrable.** Profil de forme et préréglage de lumière/matière « Studio bleu », avec comparaison côte à côte du même cadrage. Le bleu actuel est la base ; sa teinte finale sera jugée sous cette lumière.

**Acceptation.** Silhouette cohérente de face, trois-quarts et profil, au repos et écrasée. Aucun aspect bilobé ; visage lisible en petit ; reflets larges sans zones blanches brûlées ; impression de gel translucide, pas de plastique opaque. Parité CPU/GPU et test de sélection sur la nouvelle forme.

Une nouvelle scène démarre sur du bois ; une ancienne scène avec un autre sol se recharge sans changement. Le veinage reste stable au déplacement de la caméra, et les ombres/caustiques restent lisibles sur le bois.

## Lot 2 — soulever, relâcher, rebondir · fait

**Travail.** Conserver Déplacer comme outil d’édition. Faire évoluer Malaxer vers une interaction de jeu : prise locale, soulèvement, relâchement avec vitesse limitée, chute et rebond. Ajouter une action « Faire rebondir » ; le raccourci Espace ne doit agir que sur le canevas, jamais dans un champ ou un panneau.

Réutiliser le monde physique, la cage XPBD et la restitution déjà présents. Régler la compression à l’impact, l’allongement au décollage et l’amortissement progressif. Émettre des événements simples (`grab`, `release`, `impact`, `settled`) consommables par le visage. Une annulation restaure le checkpoint ; elle ne lance pas l’objet.

**Acceptation.** Chute depuis trois hauteurs, série de 30 lancers, rebonds qui perdent de l’énergie, absence de traversée du sol et de dérive permanente. Mouvement comparable à 30/60/120 Hz grâce au pas physique fixe. Aucun visage détaché. Relecture et undo/redo reproduisent l’état physique, y compris les vitesses et la cage.

## Lot 2 bis — Explorer au clavier AZERTY et sauter dans le décor

**Dépendances.** Lot 0 validé et physique de contact/rebond du lot 2 disponible. Réutiliser le même monde physique pour le personnage, les lettres et les obstacles.

**Commandes.** Un bouton **Explorer** active le contrôle de la mascotte sélectionnée. S’il y en a plusieurs, le personnage piloté est indiqué ; s’il n’y en a aucun, proposer d’en ajouter un. Afficher une aide courte à l’entrée dans le mode.

| Touche | Action en mode Explorer |
| --- | --- |
| Z / Flèche haut | Avancer |
| S / Flèche bas | Reculer |
| Q / Flèche gauche | Aller à gauche |
| D / Flèche droite | Aller à droite |
| Espace | Sauter depuis le sol ou un support |
| Échap | Quitter Explorer et revenir à l’édition |

Les directions sont relatives à la caméra, projetées sur le plan du sol. Prendre en charge le véritable clavier AZERTY ; ne pas afficher ZQSD tout en n’acceptant que WASD. Normaliser les diagonales pour conserver la même vitesse. Prévoir accélération et freinage doux, orientation du regard/corps vers le déplacement et suivi de caméra amorti. Le suivi doit garder visibles le personnage et les obstacles proches, sans passer sous le sol ni secouer l’image à chaque rebond.

**Saut et contacts.** Déclencher une impulsion au nouvel appui sur Espace, pas à chaque répétition clavier ; pas de vol ou de saut infini quand la touche reste enfoncée. Détecter le support réel sous la mascotte, y compris le dessus d’une lettre ou d’un obstacle. Conserver la compression au décollage et à l’atterrissage. Les lettres peuvent être bousculées ; les obstacles statiques bloquent le passage ou servent de plateformes. La mascotte ne fusionne pas automatiquement avec les lettres pendant la promenade.

**Décor.** Ajouter quelques obstacles simples depuis Ajouter → Objets, par exemple des blocs et des rampes. Ils sont éditables et sauvegardés dans la composition, avec une collision qui correspond à leur forme visible. Distinguer les objets décoratifs solides des objets en gelée. Définir une aire de promenade cohérente avec le sol et permettre le retour à un point sûr si le personnage tombe hors du décor.

**Propriété des entrées.** Explorer possède les commandes de locomotion ; Déplacer conserve la manipulation d’édition. Espace signifie sauter en exploration, et ne doit pas déclencher simultanément « Faire rebondir ». Aucun mouvement ni saut pendant la saisie de texte ou l’utilisation d’un champ, menu ou panneau. Vider les touches maintenues à la perte de focus, au changement d’onglet, à la pause et à la sortie du mode, même si `keyup` n’arrive jamais. Ne pas laisser la page défiler quand le canevas possède les flèches/Espace ; préserver leur comportement natif ailleurs.

**Historique et relecture.** Capturer un checkpoint à l’entrée. À la sortie normale, conserver la position finale et regrouper la promenade dans une seule entrée annulable ; un bouton « Revenir au départ » restaure le checkpoint. Éviter une transaction d’historique par frame. Enregistrer les changements de direction et les sauts sur l’horloge de simulation pour reproduire la promenade et les expressions dans les exports.

**Acceptation.** Parcours témoin sur bois avec lettres, bloc et rampe : avancer/reculer, diagonales, changements de caméra, saut, atterrissage sur une lettre et collision latérale. Aucune traversée du sol ou d’un obstacle, aucune touche bloquée après Alt-Tab ou ouverture d’un champ, aucun saut supplémentaire dû à l’auto-répétition. Vérifier la pause, le retour à l’édition, le retour au départ, un undo/redo de la promenade et une courte relecture. Les contrôles tactiles de promenade pourront suivre dans un lot distinct ; ne pas les annoncer comme déjà disponibles.

## Lot 3 — visage expressif, synchronisé avec le corps · fait

**Travail.** Remplacer les deux valeurs actuelles de clignement/sourire par un contrôleur d’expression unique par mascotte. Interpoler paupières, pupilles, regard, bouche et joues avant la projection sur la surface. Horloge déterministe, sans minuteurs indépendants dispersés.

| Situation | Réaction proposée |
| --- | --- |
| Repos | Sourire doux, clignements espacés, mouvement de repos très léger |
| Pointeur proche | Regard curieux, amplitude limitée |
| Marche au clavier | Regard dans la direction du déplacement et léger balancement du gel |
| Prise et étirement | Yeux légèrement plissés, bouche adaptée à l’effort |
| Décollage | Yeux ouverts, petite bouche surprise |
| Impact | Fermeture brève des yeux et compression du visage |
| Retour au calme | Sourire plus marqué, puis retour progressif au repos |
| Inactivité prolongée | Paupières lourdes ; réveil doux au prochain geste |

**Priorité des réactions.** Impact → prise/étirement → décollage → joie après relâchement → curiosité/repos. Une réaction forte interrompt proprement la précédente ; pas d’accumulation de grimaces. Colère, accessoires et sons restent hors du premier lot.

**Acceptation.** Chaque expression est identifiable sur une planche d’états, puis dans son geste réel. Transitions sans saut ; aucune interpolation qui coupe la bouche ou traverse le corps. Deux mascottes ont leur propre état. Pause et export cohérents ; réduction des animations respectée.

## Lot 4 — matière, petites bulles et performance · fait

**Travail.** Ajouter de petites bulles internes peu nombreuses, avec positions stables, rendu instancié et déformation cohérente. Régler transmission, épaisseur optique et absorption à l’échelle de Jelly Text. Affiner les normales et la continuité des reflets sur les courbes, notamment les S. Éviter le scintillement et la surbrillance permanente.

**Réutilisation.** Softie est sous MIT : adapter de façon ciblée son contrôleur facial, son éclairage et ses bulles, avec attribution. Ses dimensions et paramètres physiques ne sont pas ceux de Jelly Text : ne pas copier directement les valeurs d’épaisseur ou d’impulsion. Blobby Jr apporte l’expérience du clignement avant projection ; Mascot-evolution, celle des ancrages. Aucun ancien corps bilobé à reprendre. Jelly Baby reste une référence séparée ; aucun ajout de son code GPL sans décision explicite sur la licence du projet.

**Acceptation.** Comparaison visuelle avec/sans bulles, 1 puis 8 mascottes. Profil GPU après échauffement : viser 60 i/s sur l’ordinateur de référence et 30 i/s sur un mobile WebGPU identifié, avec réduction progressive des détails. Mesurer temps de frame p95, mémoire et allocations ; ne pas extrapoler les performances d’une machine à tous les appareils. Aucun accroissement continu des ressources après ajout/suppression répétés.

## Lot 5 — nettoyage et porte de sortie avant publication · fait, sans publication

**Travail.** Inventaire des imports : la saisie directe au clavier sur le canevas (`typed`) et `slurpLast` / `mergeImpulse` n’avaient plus d’appelant. La composition reste Ajouter → Texte. L’admission des gestes (`src/gestures.ts`, `src/input.ts`), la locomotion (`src/explore.ts`), le visage (`src/graphics/expression.ts`) et le rendu (`src/graphics/`) sont déjà des modules testés à part. Aide et contrat nomment les obstacles, le doigt d’édition, le focus ZQSD, les anciennes scènes (bois, contact, auto) et l’erreur récupérable. Le packaging visé est le dossier statique `dist/` (URLs relatives, `scripts/verify-dist.mjs`). Aucune publication.

**Déjà couvert par les tests CPU existants.** Anciennes sauvegardes sans `floor` / `fusionMode` / `quality`, myrtille et bois des nouvelles scènes, AZERTY, focus d’un bouton pendant Explorer, erreur `recoverable-error` qui conserve la scène, archive PNG. Le doigt d’édition est le même chemin pointeur que la souris (`pointerType: "touch"`).

## Lot 6 — corps vivant au repos et en marche · fait

**Travail.** `src/physics/life.ts` et le pas fixe. Au repos, un offset de `squash` par identifiant, plus fort sur les gouttes que sur les lettres, coupé par le sommeil profond après `BREATH_HOLD` (2,6 s) puis le `sleepTime` inchangé. Le mouvement réduit ne respire pas et s’endort sans cette attente. La marche compresse le squash au rythme de la vitesse horizontale. Le rebond et le saut arment `anticipate` (90 ms), compriment, puis appliquent `vy`. `disarmAnticipation` et l’annulation d’un checkpoint antérieur ne lancent pas.

**Tests CPU.** Respiration puis sommeil figé ; mouvement réduit sans respiration ; compression de marche ; rebond armé, compression, lancer, désarmement, undo sans lancer ; saut Explorer armé ; replay `py` / `squash` / `vy` identiques à 30/60/120 Hz. Le volume visuel reste compensé par la racine du squash.

## Lot 7 — optique de gelée · fait

**Travail.** La dispersion vive est un dixième de `OPTICAL.dispersion` (0,012). La qualité Éco, et l’auto tombé sur le budget Éco, restent à 0. Le cœur assombrit `attenuationColor` avec la profondeur optique déjà écrite dans `jellyAtten.w` : en dessous de 0,012 (plancher des S) le gain vaut 1. Les bulles dérivent lentement, déterministes, seulement sur les gouttes et les mascottes. Les lettres n’en reçoivent pas. Le mouvement réduit fige la dérive et retire les instances.

**Mesure.** Le temps de frame reste le p95 déjà affiché sur le canevas. Ce lot ne transpose pas ce chiffre à une autre machine.

## Lot 8 — onde d’impact dans la cage · fait

**Travail.** `seedCageWave` pousse la pointe et la base en opposition, sur les 24 vitesses de la cage à huit coins, à l’impact et au relâchement. L’amplitude reste sous le demi-axe. Le solveur XPBD existant ramène le volume et rejette toujours une cellule inversée. Pas de passage au continuum.

**Tests CPU.** La série de chutes du lot 2 garde chaque tétraèdre orienté. Le visage projeté reste sur la surface. Deux lettres en fusion `off` ne se lient pas pendant l’onde. L’énergie de l’onde reste sous la hauteur de la cage.

## Lot 9 — extrait muet, archive PNG · fait

**Travail.** `exportMuteExtract` rejoue `createWoodWitnessClip` : une mascotte myrtille, sol bois, lumière studio, fusion coupée, un rebond à 180 ms, durée 1,6 s. L’archive reste `FrameSequenceExporter` + `PngZipSink` (256 Mio). Le manifeste peut porter `medium: "png-sequence"`, `sceneId: "mascot-studio-bois"` et une note. Le bouton dit « Extrait muet · suite d’images ». Le fichier se nomme `jelly-suite-images.zip`. Pas d’encodeur vidéo, pas de promesse « vidéo pour ».

**Tests CPU.** Scène témoin, visage lift → impact → joie sur l’horloge du clip, archive ZIP sous le budget, format `jelly-png-sequence`, boucle fausse.

## Prochaine étape concrète

Les lots 5 à 9 sont dans le dépôt, sans publication. Hors de cette suite : son, accessoires, tactile Explorer, et le remplacement de l’éditeur hybride par un solveur continuum.

## Consignes de transmission à Cursor / Grok

Lire `AGENTS.md`, cette roadmap et les contrats existants avant d’implémenter. Le dépôt contient déjà des modifications non commitées : les préserver et ne pas repartir d’une version qui les efface. Utiliser Portly pour les serveurs, builds et tests, conformément à `AGENTS.md`.

Traiter les lots dans l’ordre, avec leurs critères d’acceptation. Distinguer clairement ce qui est implémenté, vérifié dans le navigateur ou seulement prévu. Les lots 0 et 1 sont livrés. Pour chaque lot livré, noter les fichiers modifiés, les vérifications exécutées et les limites encore ouvertes.
