# 005 — Fusion lisible, petite promenade et nouveau sol

28 septembre 2026 · Plan pour Grok · **À exécuter, non implémenté par ce document.**

Base observée : HEAD `573d358`, checkout `/Volumes/Dev/Code/Jelly-text` avec de nombreuses modifications locales légitimes. Ce plan prime sur la poursuite de lots génériques UX : le propriétaire n'a pas réussi à fusionner des lettres avec le personnage, souhaite un petit décor où se promener et rejette le sol actuel.

## Bilan honnête

| Domaine | État et preuves | Conséquence |
|---|---|---|
| Studio et commandes | U1–U5 livrés selon les rapports : toolbar nommée, aide courte, galerie organisée, réglages avancés repliés, export prioritaire | Conserver ces acquis ; ne pas recommencer la refonte UI |
| Clavier et export | U6/U7 : recettes Chrome, contraste, PNG1080 et portrait2160 relus sur disque ; pas de certification accessibilité | Base de qualification utile, pas une validation du plaisir de jouer |
| Sauvegarde | U8/U9 : bibliothèque après rechargement, aller-retourJSON, import invalide préservant la scène, annulation réelle d'export ; dernier rapport mentionne aussi ZIP d'animation | Ne pas casser formats, historique, bibliothèque et exports |
| Personnage | La scène réelle observée le28septembre montre goutte bleue, yeux/bouche/sourcils, bulles et reflets. Les finitions artistiques de004 restent ouvertes | Garder ce visage minimal ; aucun nez, joue, pommette, accessoire |
| Fusion | Prévue par contrat et code ; échec signalé par le propriétaire, **non reproduit par Codex dans cette passe de planification** | Défaut produit prioritaire. Une ancienne recette verte ne réfute pas son expérience |
| Promenade | Explorer, marche/saut, blocs/rampes et retour de sécurité existent ; la scène de promenade est surtout mascotte + JELLY | Transformer ces briques en un petit espace lisible et agréable |
| Sol | Bois par défaut confirmé dans `createDefaultDocument`; screenshot actuel : longues lignes beiges répétitives et fond gris plat | Remplacer le défaut pour les nouvelles scènes ; garder les compositions existantes compatibles |

Références : `docs/grok/retour-ux-suite-2026-09-27.md`, `retour-ux-avance-2026-09-27.md`, `retour-ux-qualite-2026-09-27.md`, `retour-studio-persistance-2026-09-27.md`. Ces résultats sont ceux des rapports Grok, pas des recettes intégralement rejouées aujourd'hui.

Référence visuelle capturée aujourd'hui, sans modifier la scène utilisateur : `artifacts/bilan-2026-09-28/scene-actuelle.png`.

## Décision produit

Le prochain palier doit rendre trois choses immédiatement perceptibles : **je peux me déplacer, la matière réagit au contact, le lieu met le personnage en valeur**. Un moteur physiquement plausible mais dont la fusion est invisible ou difficile à obtenir ne satisfait pas ce brief.

Fusion signifie ici raccord continu et déformable entre un personnage et une lettre, puis séparation lisible. Cela ne signifie pas remplacer deux objets par une nouvelle identité, absorber définitivement une lettre ou fusionner deux visages. Conserver les objets et l'historique.

Direction proposée : petit jardin abstrait de bureau, sol minéral clair mat, volumes sobres aux angles doux, personnage bleu comme accent principal. Une rampe basse et un palier donnent un but à la promenade ; une zone de lettres donne un but au contact. Pas de grande carte, combat, score, collecte, végétation animée, texture photographique lourde ou moteur de terrain dans ce lot.

## Ordre et effort

Tous les lots sont destinés à Grok ; ne pas changer automatiquement son modèle configuré. S/M/L désignent une charge relative, pas une promesse de durée.

| Ordre | Lot | Priorité | Raisonnement conseillé | Charge | Dépendance |
|---|---|---|---|---|---|
| 1 | F0 — reproduction de la fusion | P0 | high | M | — |
| 2 | F1 — correctif et preuve visuelle de fusion | P0 | high | M à L selon cause | F0 |
| 3 | S1 — nouveau sol de référence | P1 | high | S à M | Baseline F0 conservée |
| 4 | D1 — petite scène de promenade | P1 | high | M | F1 + S1 |
| 5 | Q1 — recette combinée et livraison | P1 | high | M | Tous les lots |

Exécution séquentielle. Si F1 se révèle un chantier moteur plus large, livrer le diagnostic exact et un périmètre de correction séparé ; S1 peut avancer sans déclarer la fusion réglée.

## F0 — retrouver le geste qui échoue

Lire le skill `/Users/legoussejerome/.agents/skills/diagnosing-bugs/SKILL.md`. Construire un cas minimal dans un profil de navigateur de test : une mascotte et une lettre pleine, moteur hybride, taille1, recette Gelée, fusion Au contact, simulation en lecture. Tester ensuite O/B pour les ouvertures. Reproduire via les vrais contrôles, pas uniquement en injectant deux centres qui se chevauchent.

Sources prioritaires :

- `src/physics/world.ts` : `updateLinks`, `resolveContact`, `updateFusion`, `tethersFrom` ;
- `src/sdf/topology.ts` : `canFuseIdentities`, `perchedAbove`, contact de surface ;
- `src/engines/hybrid.ts`, `src/runtime.ts`, `src/explore.ts`, `src/explore-session.ts` : synchronisation, marche, pause, transactions ;
- `src/graphics/mascot-surface.ts`, `src/sdf/field.ts`, `src/sdf/gpu-field.ts` : peau isolée et union commune ;
- `scripts/verify-physics.ts`, `verify-mascot.ts`, `verify-explore.ts`, tests de gestes et diagnostics existants.

Faits établis dans le code au moment du plan :

1. `canFuseIdentities(a,b)` vaut `!a.mascot || !b.mascot` : personnage+lettre autorisé, deux personnages exclus. Aucune restriction de couleur dans cette fonction.
2. `enabled` exige modes différents de off, identités compatibles et absence d'appui `perchedAbove`.
3. `contact.gap > .003` empêche la création du lien. En mode contact, la paire contenant une mascotte attend environ10ms et croît sur120ms ; en mode slow, attente400ms/croissance850ms. Ce sont les valeurs actuelles à diagnostiquer, pas des valeurs à augmenter au hasard.
4. `perchedAbove` utilise hauteur et distance horizontale ; une différence de hauteur peut expliquer une exclusion, sans prouver que c'est la cause du signalement.
5. La clé de cache de contact dans `world.ts` comprend position/forme/cage, mais pas explicitement `yaw`. Vérifier si une rotation à position constante exige une invalidation ; ne pas conclure avant reproduction.
6. Explorer remet explicitement la simulation en lecture. Une explication par la pause seule ne suffit donc pas pour un échec en promenade.
7. La scène d'accueil contient une goutte sans `mascot:true` et JELLY ; une vraie mascotte vient d'Ajouter ou d'une scène dédiée. Décrire précisément quel objet est testé.

Hypothèses à classer et discriminer :

- Contact latéral classé comme appui vertical : comparer même hauteur puis saut/position surélevée ; relever `perchedAbove`.
- Contact trop bref ou mal échantillonné pendant le déplacement : comparer approche lente, arrêt1s au contact, puis vitesse de marche normale ; relever gap, durée et lien.
- Mode off/pause ou paramètres peu lisibles : relever l'état effectif avant/après le geste, sans attribuer d'emblée la faute à l'utilisateur.
- Lien physique existant mais union mal visible ou peau isolée encore active : comparer `links/tethers/fusion` et rendu pendant le même intervalle.
- Cache ou synchronisation de position/orientation périmé : faire varier une seule transformation et vérifier l'invalidation.

Instrumentation minimale temporaire, identifiée et retirée avant livraison. Journal par paire : IDs, modes, état de lecture, gap, perched, contactAge, présence/growth du lien, activation de la peau isolée si accessible. Les compteurs prouveront le chemin moteur ; une capture/séquence prouvera sa lisibilité. Aucun des deux ne remplace l'autre.

Livrable F0 : reproduction répétable, hypothèses réfutées/confirmées, courte séquence réelle et cause localisée OU absence de reproduction précisément circonscrite. Ne pas écrire « fonctionne » parce qu'un ancien test préfabriqué passe.

## F1 — fusion obtenue avec un geste ordinaire

Appliquer le plus petit correctif à la cause établie. Si un seuil d'appui est en cause, préserver le vrai perch/saut ; si le rendu masque un lien, ne pas affaiblir toutes les collisions pour le compenser. Ne pas supprimer la séparation de deux mascottes.

Critères :

- En Au contact et lecture, une approche latérale ordinaire vers une lettre donne un raccord visible, sans pixel de visée particulier ni emboîtement artificiel. Critère de recette proposé : au plus1s après maintien au contact ; en Lent, la progression reste lisiblement plus lente.
- Refaire10approches à partir du même départ avec les contrôles réels : noter succès/échec, direction et vitesse. Les tentatives ratées restent dans le rapport.
- Le visage reste sur la mascotte, sans doublon ou clignotement. La peau isolée et la surface commune ne se superposent pas visiblement.
- Retrait = étirement puis séparation ; pas de lien invisible persistant à distance, pas de téléportation, pas de lettre définitivement avalée.
- Fusion désactivée conserve la collision, deux mascottes gardent deux visages, sauter sur une lettre n'active pas le contact latéral à tort.
- Rejouer déplacer/malaxer/explorer, pause→reprise, Escape, Undo/Redo, sauvegarde/rechargement selon leur contrat. Un fichierJSON ne promet pas de sauvegarder les liens physiques instantanés.

Si la manipulation est correcte mais peu découvrable, ajouter une indication courte dans la scène de démonstration, liée à l'état réel : « Approche le personnage sur le côté d’une lettre ». Si la simulation est en pause ou la fusion désactivée, expliquer cet état. Pas de toast continuel par frame ni de nouvelle barre de diagnostics publique.

Créer une scène « Fusion » minimale et évidente dans la galerie : mascotte, deux lettres, espace suffisant pour approcher. Conserver une identité stable des objets, caméra montrant la zone de contact. Cette scène ne doit pas passer automatiquement en mode Explorer ni bouger sans action de l'utilisateur.

## S1 — remplacer le sol par défaut

Constat : `src/graphics/table.ts` dessine le bois avec des ondes et joints répétitifs (`boards=7`, calcul en `positionWorld`). La capture réelle montre une grande surface beige striée, des repères surdimensionnés et un horizon gris. La céramique actuelle utilise aussi un bruit haute fréquence ; sélectionner Céramique sans la qualifier n'est pas une solution suffisante.

Cible : **minéral clair mat**, variation subtile, sans joints réguliers, veines ni grain visible à l'échelle du personnage. Ombre de contact et caustiques doivent ancrer le gel. À cette étape, ne pas modifier la matière du personnage pour compenser le sol.

Point de départ artistique proposé, à valider en captures comparables : couleur sRGB `#DADDD7`, rugosité0.85–0.95, metalness0, clearcoat0 ; variation de luminance au plus2–3% si nécessaire, filtrée et stable à distance. Traduire correctement sRGB vers l'espace de travail de Three : ne pas coller les composantes hexadécimales directement dans un `vec3` linéaire sans conversion. Tester un fond neutre légèrement plus clair, environ `#E9ECE7`, sans effacer les contours bleus ni saturer les caustiques.

Implémentation préférée : réutiliser le type de sol `plain` et lui donner une présentation cohérente « Minéral »/« Mat » dans l'UI, plutôt qu'étendre le formatJSON pour un changement cosmétique. Comparer surface strictement unie et microvariation discrète ; retenir la meilleure à plan rapproché et en marche. Conserver wood/ceramic disponibles pour les compositions existantes.

Sources : `src/graphics/table.ts`, éventuellement `src/graphics/environment.ts` pour fond, `src/app/scene.ts`, `src/ui/light-panel.ts` (localiser le sélecteur réel), `src/ui/fixtures.ts` et descriptions de scènes. Vérifier les noms exacts avant édition.

Compatibilité obligatoire : changer le défaut des NOUVELLES scènes n'autorise pas à réécrire les scènes sauvegardées. `validateScene` accepte actuellement un ancien fichier sans floor et le remplit avec wood ; conserver ce fallback historique, même si `createDefaultDocument` passe à plain. Une composition explicitement wood reste wood. Mettre à jour les tests de défaut sans réécrire ceux de migration comme s'ils avaient toujours voulu plain.

Captures même caméra/lumière/personnage avant/après, au repos et en mouvement, plus exportPNG. La texture ne scintille pas, ne dessine pas de moiré ; le gel et ses bulles demeurent le sujet.

## D1 — un petit décor jouable

Construire une scène dédiée « Petit jardin » ou « Promenade », accessible dans les scènes de découverte, sans remplacer silencieusement le document utilisateur. Le premier écran de l'app peut rester un studio simple ; ce décor est chargé explicitement.

Composition proposée :

- Mascotte au premier plan, orientée vers un espace libre.
- Zone de fusion avec2lettres sur un côté, visible dès le départ.
- Une vraie rampe basse menant à un palier ; continuité d'appui, hauteur franchissable avec la locomotion existante.
- Deux ou trois petits volumes opaques en périphérie (bornes/pierres abstraites) pour donner de la profondeur et des repères. Palette minérale, sauge et une touche terre cuite désaturée ; aucun accessoire ajouté au personnage.
- Boucle de circulation lisible, sans couloir serré ; conserver au moins2diamètres de personnage autour de la zone principale.

Budget de départ :1mascotte +2lettres +4à6obstacles maximum. Réutiliser `prop: block/ramp`, géométries et tailles sérialisées. Pas de nouveau type végétation/terrain, pas de schéma de décor parallèle. Si des formes arrondies visuelles sont proposées, leurs collisions doivent rester suffisamment proches : pas de gros faux arrondis traversables. Préférer quelques objets crédibles à une multiplication de détails.

Échelle : mesurer le diamètre réel de la mascotte, définir les distances en multiples de cette mesure puis convertir aux unités du monde. Garder la scène initiale dans un rayon d'environ0.6m autour de l'origine, sous le seuil de récupération actuel0.92m. Ne pas déplacer la frontière de sécurité pour masquer un cadrage trop large.

**Correctif indispensable identifié dans le source :** `PropMeshes.update` utilise une BoxGeometry tournée de-0.48rad pour la rampe, tandis que `heightOnSolid` utilise une pente linéaire ascendante sur+x entre ses bornes. La surface dessinée n'est donc pas celle de collision. Avant la promenade, construire un véritable prisme triangulaire dont le dessus suit exactement cette fonction, avec même position/extents ; ne pas simplement augmenter la friction ou téléporter le personnage au sommet. Vérifier visuellement pied/sol en bas, au milieu et en haut, dans les deux sens. Examiner aussi le raycast de sélection : le proxy ne doit pas permettre de saisir une grande zone vide au-dessus de la rampe.

Sources : `src/graphics/props.ts`, `src/physics/solids.ts`, `src/ui/fixtures.ts`, `src/diagnostics/fixtures.ts`, `src/ui/scene-picker.ts`, `src/explore.ts`, `src/explore-session.ts`, intégration runtime si indispensable. Préférer une fixture UI dédiée au décor ; ne pas modifier un benchmark diagnostique historique pour lui ajouter des obstacles. Le convertisseur actuel des fixtures ne transmet pas de props : intégrer proprement la scène sans perdre ses obstacles au chargement.

Caméra : personnage et chemin devant lui visibles, horizon discret, pas de brusque changement de zoom, pas de décor qui masque le visage. Adapter le cadrage de la nouvelle scène et le suivi existant seulement si une reproduction le justifie. Respecter les zones occupées par panneaux desktop/mobile. Tester montée/descente, saut, contour des obstacles, demi-tour, récupération après sortie, sortie d'Explorer et Undo. Le décor doit rester dans les exportsPNG/ZIP et dans le JSON ; une scène importée restitue les obstacles.

## Q1 — définition de livraison

Un lot n'est pas terminé parce que le build passe. Fournir :

1. Preuve de la fusion réelle : cause, geste de départ,10tentatives et séquence avant/contact/étirement/séparation, avec modes et état de lecture.
2. Comparaison du sol à réglages constants, capture de la petite promenade et trajet réel rampe→palier→lettres.
3. Tests ciblés contacts/perch/identités, rampe visuel-collision, ancienJSON/nouveau défaut, fixture props, historique et exports. Un test représentatif doit échouer avant le correctif du bug puis passer après.
4. Baseline puis mesure comparable même matériel/viewport/qualité : médiane et p95 des frames sur60s, objets/drawcalls si disponibles, mémoire observée. Cible proposée : pas plus de15% de dégradation du p95 imputable au petit décor ; si dépassée, simplifier d'abord le décor. Aucune promesse GPU matérielle si la mesure n'est pas accessible.
5. `npm run check` final via Portly ; contrôle réel1280×720 et390×844. Téléphone physique et lecteur d'écran restent non vérifiés tant qu'ils ne sont pas utilisés.

Artefacts : `artifacts/fusion-promenade-2026-09-28/`. Rapport `docs/verification/fusion-promenade-2026-09-28.md`. État par lot et retour Grok sous `docs/grok/`. Chaque résultat indique code, navigateur, viewport, scène, actions et limites ; ne pas attribuer au lot le diff historique.

## Consignes d'exécution pour Grok

Ce document est le plan demandé, pas la preuve d'un lancement. À la prise en charge, lire le contexte actuel et les rapports récents ; ne pas relancer les anciens lots U1–U9.

- Portly obligatoire : commencer par status, réutiliser Jelly Text/dev5273 ; tests/builds/scripts temporaires par temp puis wait. Aucun serveur concurrent ou travail sur les autres projets.
- Pas de reset, stash, clean, restore, commit, push, déploiement, dépendance ou contournement de permissions. Pas de sous-agents. Aucun accès au profil utilisateur pour les recettes.
- À l'exécution de ce plan, les anciennes réservations générales du moteur sont remplacées par les exceptions ciblées F0/F1 (contact/fusion uniquement), S1 (sol/fond/défaut et compatibilité), D1 (obstacles/fixture/cadrage). Elles n'autorisent pas une refonte du moteur ou de la topologie.
- Respecter les contrôles et tests existants, garder tous les fichiers locaux légitimes. Une optimisation ou une modification sans reproduction ne remplace pas F0.
- Mettre à jour l'état après chaque lot. Si la fusion reste incertaine, le dire explicitement même si le sol et le décor sont beaux.
- La validation finale demandée est : **« je marche vers une lettre, je vois la fusion, je me sépare, je monte la rampe et j'exporte cette scène »**.
