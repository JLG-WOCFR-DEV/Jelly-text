# Personnage — qualification Grok du 25 septembre 2026

Reprise sur `codex/grok-g10-a11y`, HEAD `573d35825faa7437326d601eda87198c43485ce6`. Le manifeste `docs/grok/etat-personnage-2026-09-25.json` correspond : 27 empreintes, aucun écart. Le travail déjà présent dans le checkout a été conservé. Aucun commit, push, ni déploiement.

Three reste `0.185.1`. Serveur réutilisé : Portly `Jelly Text/dev`, sain, `http://127.0.0.1:5273`. Navigateur des recettes : Chrome 153.0.8010.54, adaptateur Apple Metal 3. Les horodatages GPU matériels sont restés indisponibles : les champs sont `null`, jamais zéro.

## Lots

| Lot | État | Preuve | Limite |
| --- | --- | --- | --- |
| H0 | FAIT | `h0-crowd-bounce-dpr1.json`, `h0-crowd-rest-dpr1.json` | Charge locale, pas un mobile |
| H1 | FAIT | Trois passages `h1-crowd-*-pass*.json`, tests mascotte | Le gain de cadence d’affichage n’est pas revendiqué |
| H2 | FAIT | `h2-mixed.json`, puis le refus dans l’app `h2-budget-after.png` | Le téléphone reste hors sujet |
| H3 | PARTIEL : endurance/export acquis, gestes à préciser | `h3-session.json`, `h3-animation.zip`, cinq minutes | 50 tentatives dont 13 ratés ; `document.hidden` est resté faux |
| H4 | FAIT | Planche `h4-*.png` | Le site Softie ouvert aujourd’hui montrait l’écran de réveil, pas le gel 3D |
| H5 | NON VÉRIFIÉ | Protocole ci-dessous | Aucun téléphone physique dans la session |

## H0 — baseline

Page `/scripts/review-crowd.html`. Huit personnages, Élevé, caustiques 1024, 960×540 logiques, DPR de rendu 1, Chrome `devicePixelRatio` 1. La recette passe `reduced=false` au visage ; le `matchMedia` de cette fenêtre Chrome était faux. Trois secondes de chauffe, quinze mesurées. 901 intervalles, 280 rebonds, huit corps actifs, 96 bulles, 79 776 784 octets de buffers applicatifs, aucun dépassement, console vide.

| Passage | Cadence médiane / p95 | CPU total | CPU visage | CPU peau |
| --- | ---: | ---: | ---: | ---: |
| Rebonds | 16,7 / 17,6 ms | 5,6 ms | 2,0 ms | 1,6 ms |
| Repos | 16,7 / 17,6 ms | 4,1 ms | 2,9 ms | 0 ms |

Au repos les corps sont endormis (`activeBodies` médian 0) et la peau en cache ne se réécrit pas. Le visage reste le plus gros poste CPU. Les tests mascotte, expression et bulles étaient verts avant correctif, job Portly `tmp_e8723ddd`.

Une sonde Node, hors navigateur, séparait le coût : environ 1,35 ms par image pour huit visages, dont 0,62 ms de `computeVertexNormals`. Trente images au même temps coûtaient encore 1,31 ms, parce que la géométrie était réécrite. Quand le temps avance, la pose change à chaque image : une clé identique ne saute presque jamais pendant la recette de rebonds.

## H1 — visage

Cause retenue : chaque pièce appelait `computeVertexNormals`, qui alloue huit `Vector3` par pièce, et chaque mise à jour réécrivait les sommets même quand `FaceController.step` rendait la même pose (`dt = 0`).

Correctif dans `src/graphics/mascot.ts` seulement :

- `step` est toujours appelé. La géométrie n’est réécrite que si la pose, la position, le yaw, le squash, l’échelle, le slurp, la taille ou les 24 déplacements de cage diffèrent en valeur exacte. La clé est un tableau de nombres, pas un float32 : un arrondi rendait toute pose « différente ».
- Une pièce masquée (`slurp >= 0,98`) oublie sa clé et se recalcule au retour.
- Les normales indexées suivent la même accumulation que Three. L’écart mesuré sur les 9 080 sommets est 0. Le repli reste `computeVertexNormals` si la géométrie n’est pas indexée.
- Le cache vit sur le visage et disparaît dans `remove` / `dispose`.

`scripts/verify-mascot.ts` couvre les trente mises à jour identiques, le clignement au repos, le mouvement réduit, l’impact, le regard caméra, la translation / le yaw / le squash, la cage mutée en place, la pupille, la pause, le retour dans le temps, et l’ajout / le retrait de deux à huit identités. Les positions sont comparées après arrondi float32. Les normales sont comparées à `computeVertexNormals` avec un écart de 0.

Même recette H0, trois passages :

| Passage | Visage médian | CPU total médian | Cadence p95 |
| --- | ---: | ---: | ---: |
| Rebonds, avant | 2,0 ms | 5,6 ms | 17,6 ms |
| Rebonds, passes 1–3 | 0,8 / 0,8 / 0,8 ms | 4,8 / 4,9 / 4,8 ms | 17,8 / 17,9 / 18,0 ms |
| Repos, avant | 2,9 ms | 4,1 ms | 17,6 ms |
| Repos, passes 1–3 | 1,4 / 1,4 / 1,6 ms | 3,0 / 3,1 / 3,1 ms | 18,2 / 18,1 / 18,1 ms |

La médiane d’affichage reste 16,7 ms. Le p95 de trame a un peu monté sur la session longue ; ce n’est pas présenté comme un gain d’images. Le gain retenu est le CPU du visage, stable au-dessus du dixième de milliseconde. En Node, une horloge figée passe de 1,31 ms à 0,004 ms par image : ce gain-là n’existe que lorsque la pose et le corps ne changent pas.

Aucune optique, aucune physique, aucun plafond GPU. `npm run check` final : job `tmp_112b77bf`, sortie 0. L’avertissement de bundle d’environ 1,22 Mo est celui déjà connu.

## H2 — scènes mixtes

Fixture nouvelle `scripts/review-handoff-mixed.html`, moteur de production, solveur réel, sans caustiques. Les ponts marqués synthétiques ne viennent pas du solveur. Job navigateur `tmp_d22e0d2b`.

| Cas | Peaux | Briques | Issue |
| --- | ---: | ---: | --- |
| Mascotte + B éloignées | 1 | 32 | La lettre reste dans le maillage commun |
| Mascotte + B / O / 8 en contact | 0 | 68 | Union, ouvertures visibles |
| Mascotte + B séparées | 1 | 24 | La mascotte retrouve sa peau |
| Deux mascottes 0,5 / 1 / 2, contact puis écart | 0 puis 2 | 24 / 72 / 300 puis 0 | Retour peau, briques communes à 0 |
| Quatre paires | 0 | 240 | Aucun dépassement |
| Huit mascottes + JELLY | 8 | 100 | Lettres et mascottes coexistent |
| Pont synthétique qui traverse | 0 | 88 | La mascotte entre dans l’union |
| Pont retiré | 1 | 0 | Retour peau, aucun résidu commun |
| Deux mascottes taille 2 | 0 | 300 | Sous le plafond |
| Quatre mascottes taille 2 | 0 | 370 | Proche de 384, rendu obtenu |
| Cinq mascottes taille 2 groupées | — | 456 demandées | `Budget de surface dépassé (456/384 briques).` |
| JELLYBOY en taille 2 | — | 592 demandées | Même refus |
| Après refus, une mascotte | 1 | 0 | La fixture récupère en préparant une scène neuve |
| Scène vide | 0 | 0 | 0 bulle |

L’inspecteur sur B, O et 8 au contact, dans `h2-mixed.json`, trouvait 0 arête ouverte et des normales unitaires, mais une distance maximale au champ de 3,27 mm, 3,96 mm et 7,42 mm. Ce booléen `valid` faux venait de l’outil : `inspectSurface` appelait `evalDistance` sans les ponts, alors que le rafraîchissement du moteur les inclut. Le maillage n’a pas été modifié. La reprise du diagnostic est plus bas.

Les temps GPU de cette matrice sont `null`. Une 404 de ressource au chargement de page n’a pas de message d’erreur WebGPU associé.

### Refus de budget dans l’application

Scène importée par « Importer un fichier » : `h2-size2-five.json`, les cinq mascottes taille 2 groupées à 0,1 m. Chrome 153, viewport 1280 × 800, DPR 1.

| Moment | Observé |
| --- | --- |
| Avant | « Mascotte · Studio bleu », 77 933 740 octets, 25 géométries, 33 textures. Capture `h2-budget-before.png` |
| À l’import | Message visible : « Budget de surface dépassé (456/384 briques). » Ton `error`. La composition affichée reste la mascotte témoin. La toile montre encore cette mascotte, pas un maillage cassé. Pause enclenchée. Aucune erreur de page. Capture `h2-budget-after.png` |
| Récupération | Recharger la carte « Mascotte · Studio bleu ». Le message disparaît, les mêmes compteurs reviennent, la simulation reste en pause (`aria-pressed` vrai). Capture `h2-budget-recovered.png` |

Le moteur refuse la scène trop grande, annule la commande et réaffiche la dernière scène acceptée. Aucune modification de `bricks.ts` ni du runtime. La reprise manuelle est le bouton lecture de la pause, non réappuyé après ce refus.

## H3 — session dans l’application

Chrome 153.0.8010.54, viewport 1280 × 800, DPR 1, Portly `Jelly Text/dev`. Aide rangée. Scène témoin : « Mascotte · Studio bleu ». Journal `h3-session.json`. Une 404 de ressource, aucune erreur de page.

### Vingt cycles

Chaque cycle charge Huit mascottes, puis Promenade, puis revient à la mascotte. Les vingt retours affichent la mascotte, ton `ready`, message vide. À chaque retour : 77 933 740 octets, 25 géométries, 33 textures, 32 bulles. Ces nombres ne bougent pas du premier au vingtième cycle.

### Cinquante tentatives d’interaction

Douze rebonds (« Faire rebondir »), quatorze tentatives de malaxage relâché (« Malaxer la gelée »), douze tentatives de déplacement relâché (« Déplacer un objet »), douze tentatives d’annulation par Échap. Le pointeur a touché le corps 25 fois et l’a manqué 13 fois. Après chaque geste noté, la transaction affichée sur la toile est vide et le geste est au repos. Annuler reste disponible. Ce relevé ne compte pas les entrées d’historique une à une.

Revue Astra du 26 septembre : le journal conserve huit échantillons et le dernier résultat, pas cinquante parcours détaillés. Il ne démontre donc ni cinquante prises physiques réussies ni douze transactions réellement annulées. La recette complémentaire doit vérifier la prise et la transaction avant le relâchement ou Échap.

### Pause

Le bouton pause passe à `aria-pressed=true`, puis au second appui à `false`. Message vide.

### Onglet

Une seconde page `about:blank` a été mise au premier plan, puis Meta+T a été envoyé dans une reprise. `document.hidden` est resté faux et `visibilityState` est resté `visible`. La mise en arrière-plan réelle n’est pas établie. Ce n’est pas un téléphone.

### Cinq minutes

Même mascotte, panneau Debug ouvert, onze échantillons espacés de 30 s, du temps 1 ms au temps 300 078 ms.

| | Médiane | p95 | Buffers | Géométries | Textures | Bulles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Les onze échantillons | 16,7 ms | 17,3 à 18,7 ms | 77 933 740 | 25 | 33 | 32 |

Aucun message d’erreur. Les horodatages GPU ne sont pas relus ici.

### Clip et archive

Enregistrement réel : deux rebonds et un glisser, 675,8 ms. Lecture revenue à « Un enregistrement est prêt ». « Retour au début » a refusé ce clip : « La composition a changé depuis l’enregistrement. » Un second clip composé seulement de rebonds accepte le retour au début, avant et après la lecture (`h3-followup.json`). La revue Astra retrouve une protection explicite de la composition éditée dans le runtime : le refus ne démontre pas un défaut. Les preuves archivées ne contiennent pas les documents et événements nécessaires pour attribuer individuellement la modification au glisser.

Archive téléchargée `h3-animation.zip`, 3 949 259 octets, nom `jelly-animation.zip`. Manifeste v1 : 22 PNG, 1080 × 808, 30 images/s, `loop: false`, durée 675,8 ms. Le compte 22 est `ceil(0,6758 × 30) + 1`. Les 22 images sont des PNG de cette taille, toutes différentes, la première et la dernière ne se confondent pas. `h3-zip-frame-000000.png` montre la mascotte et le bois, sans barre d’outils. Ce n’est pas une boucle parfaite, ni un MP4.

## H4 — Softie

Le 25 septembre 2026 à 16:57 UTC, `https://softie.520ai.site/` répondait HTTP 200. Après 2,5 s la page montrait l’écran « réveil », pas le gel 3D. Aucun réglage du site n’a été modifié. La référence 3D reste `artifacts/audit-2026-09-25/softie-personnage-reference.png` : illustration violette, joues, étincelles et accessoire, yeux fermés en arcs. Ces ajouts ne font pas partie du visage demandé.

Planche locale, une mascotte, surface lisse : face, trois-quarts, profil, yeux ouverts / mi-clos / fermés, grille, compression. Fichiers `h4-*.png`.

Lecture : les paupières fermées sont des arcs sans pupille débordante ; les bulles restent dans le volume ; la grille se déforme à travers le gel, donc la transmission n’est pas un simple vernis ; aucun grain n’a été ajouté. Aucun shader, aucune lumière et aucune densité n’ont été recalibrés. Un ajustement d’épaisseur de paupière ne se justifie pas à partir de l’illustration plate ni de l’écran de réveil.

## H5 — protocole mobile

À exécuter sur un téléphone physique déjà autorisé en HTTPS de confiance. Ne pas lever un avertissement de certificat et ne pas publier le serveur.

| Champ | Valeur |
| --- | --- |
| Modèle, OS, navigateur et version | |
| WebGPU annoncé par le navigateur | |
| Résolution, DPR, orientation | |
| Profil Auto, puis Éco, puis Élevé si le budget tient | |
| 1 / 4 / 8 personnages | |
| Chauffe, durée, nombre d’échantillons, médiane, p95 | |
| Cinq minutes, puis retour après arrière-plan | |
| Sélection, déplacement, malaxage, relâchement | |
| Un panneau ouvert ne déplace pas la gelée | |
| Mouvement réduit | |
| Portrait et paysage | |

Cible indicative : 30 images/s au minimum sur cet appareil, avec le p95 publié. Le DPR 2 du Mac ne remplace pas cette ligne.

## Correctif retenu

| | |
| --- | --- |
| Avant | Visage 2,0 ms en rebonds et 2,9 ms au repos, réécriture même pose figée |
| Cause | `computeVertexNormals` alloue à chaque pièce ; l’absence de clé réécrivait une pose inchangée |
| Décision | Garder le saut de géométrie et les normales équivalentes |
| Fichiers | `src/graphics/mascot.ts`, `scripts/verify-mascot.ts` |
| Hors production | `scripts/review-handoff-face-cost.ts`, `scripts/review-handoff-mixed.ts` |
| Limite | Le saut ne s’applique pas tant que le clignement ou le corps bougent. Le gain de rebonds vient des normales |

## Ticket 2 — diagnostic des contacts, rejoué

`scripts/inspect-surface.ts` accepte maintenant les ponts et fige corps et ponts avant la lecture GPU. Le seul appel de `scripts/review-handoff-mixed.ts` passe `host.tethers()`. Aucun fichier de moteur n’a changé. Les chiffres de `h2-mixed.json` sont conservés. La reprise est `h2-contacts-tether-diagnostic.json`, job Portly `tmp_f84e3b5a`, mêmes écarts, mêmes durées de règlement (B 40 images, O et 8 30).

Sur la même pose, l’appel sans pont reproduit les millimètres archivés à l’identique, y compris le nombre de sommets. L’appel avec le pont unique change seulement la distance au champ.

| Contact | Ponts | Sommets | Maximum sans pont | Maximum avec pont | p95 raffiné avec pont | `valid` avec pont | Bords ouverts |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| B | 1, rayon 13,5 mm | 39 168 | 3,271 mm | 0,066 mm | 0,084 mm | vrai | 0 |
| O | 1, rayon 15,0 mm | 37 104 | 3,957 mm | 0,088 mm | 0,085 mm | vrai | 0 |
| 8 | 1, rayon 13,1 mm | 37 872 | 7,422 mm | 0,066 mm | 0,085 mm | vrai | 0 |

Le seuil de l’inspecteur est 0,5 mm. Ces trois contacts le respectent une fois le cou compté. Cela qualifie l’erreur de mesure, pas un nouveau maillage. Les autres scènes de la matrice n’ont pas été réinspectées.

## Tickets pour Codex

1. Budget : qualifié dans l’app, voir la section H2. Le message, la mascotte précédente et l’absence de crash sont observés. Aucun correctif proposé.
2. Fermé pour B, O et 8 : les plusieurs millimètres venaient de l’inspecteur sans pont. Le moteur n’a pas été repris.

## Reste à faire

**Mise à jour du 26 septembre :** la [reprise Astra](astra-personnage-2026-09-26.md) complète les gestes admis, obtient un masquage natif court avec reprise et observe le vrai rendu Softie. La liste ci-dessous est celle du retour Grok initial ; le téléphone physique et la finition artistique restent ouverts.

1. Téléphone réel, selon le protocole H5. La cadence du Mac ne qualifie pas le geste tactile.
2. Un onglet réellement masqué : dans cette session Chrome, `document.hidden` n’est pas devenu vrai.
3. Le site Softie, revu quand le gel 3D est réellement affiché, avant tout recalibrage.
